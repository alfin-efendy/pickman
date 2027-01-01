// Duplicated code: a copy in the product code fails, unless .jscpd-baseline.json names it. How long a
// copy is stands in .jscpd.json. jscpd finds the copies. Which of the places of one it pairs depends
// on the names of the files, so the baseline holds no pairs: it holds every run of a few tokens at the
// places of the copies, and at how many places each stood.
//
//   bun tools/check/checks/50-quality-duplicates.ts --update-baseline
//
// writes the baseline again from the copies of this checkout.

import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"

import { toolPath } from "../../quality/install"
import { productCode } from "../../quality/product"
import { brokeDownReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"
import { readVersions } from "../versions"

export const part = "quality"

const CONFIG = ".jscpd.json"
const BASELINE = ".jscpd-baseline.json"

/** The languages that are read, by the names jscpd gives them. */
const LANGUAGES = [
  { format: "typescript", ending: ".ts", name: "TypeScript" },
  { format: "svelte", ending: ".svelte", name: "Svelte" },
  { format: "dart", ending: ".dart", name: "Dart" },
  { format: "rust", ending: ".rs", name: "Rust" },
]

/** A position counts the bytes of its file. */
type Place = { name: string; start: number; startLoc: { position: number }; endLoc: { position: number } }
type Copy = {
  format: string
  fragment: string
  lines: number
  tokens: number
  firstFile: Place
  secondFile: Place
}
type Report = { duplicates: Copy[]; statistics: { formats: Record<string, { sources: number }> } }

/** The tokens that stand in one run of the baseline. A shorter place is one run. */
const RUN = 30

/** A comment, which is the first group and is no token, a text between quotes, a word, or one sign. */
const TOKEN = /(\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|\/\/.*)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[\w$]+|\S/g

/**
 * Runs jscpd over the product code and nothing else, which stands in a folder of its own for the run:
 * jscpd takes folders, and a list of all the files would be too long for a command line on Windows.
 * It gives the report, or throws with the reason why nothing can be said of the copies.
 */
function scan(root: string, jscpd: string): Report {
  const place = mkdtempSync(join(tmpdir(), "pickman-copies-"))
  try {
    const code = join(place, "code")
    mkdirSync(code)
    const files = productCode(
      root,
      LANGUAGES.map((language) => language.ending),
    )
    for (const file of files) {
      mkdirSync(dirname(join(code, file)), { recursive: true })
      copyFileSync(join(root, file), join(code, file))
    }
    const command = [
      jscpd,
      ...["--config", resolve(root, CONFIG)],
      ...["--format", LANGUAGES.map((language) => language.format).join(",")],
      ...["--reporters", "json", "--output", join(place, "report")],
      ".",
    ]
    const ran = start(command, { cwd: code })
    if (ran.code !== 0) throw new Error(brokeDownReason("jscpd", ran))
    const report = JSON.parse(readFileSync(join(place, "report", "jscpd-report.json"), "utf8")) as Report
    // A setting that hides a language would let every copy in it pass.
    const unread = LANGUAGES.filter(
      ({ format, ending }) =>
        files.some((file) => file.endsWith(ending)) && !report.statistics.formats[format]?.sources,
    )
    if (unread.length > 0) {
      const names = unread.map((language) => language.name).join(", ")
      throw new Error(
        `jscpd read no ${names}, so its copies are not known. Look at the settings in ${CONFIG}.`,
      )
    }
    return report
  } finally {
    rmSync(place, { recursive: true, force: true })
  }
}

/** The file of a place. jscpd puts the language behind the name of a block of a .svelte file. */
const fileOf = (place: Place) => place.name.replaceAll("\\", "/").replace(/:[a-z]+$/, "")

/** Every run of tokens at the places of the copies, each with the places where it stands. */
function runsOf(root: string, copies: Copy[]) {
  const files = new Map<string, { text: string; at: number }[]>()
  const tokensOf = (file: string) => {
    let tokens = files.get(file)
    if (tokens === undefined) {
      // latin1 has one character for each byte, so that an index is a position as jscpd counts it.
      tokens = [...readFileSync(join(root, file), "latin1").matchAll(TOKEN)]
        .filter((found) => found[1] === undefined)
        .map((found) => ({ text: found[0], at: found.index }))
      files.set(file, tokens)
    }
    return tokens
  }
  const places = new Map<string, Set<string>>()
  const runsAt = (place: Place) => {
    const file = fileOf(place)
    const tokens = tokensOf(file)
    const first = tokens.findIndex((token) => token.at >= place.startLoc.position)
    const here = tokens.filter(
      (token) => token.at >= place.startLoc.position && token.at < place.endLoc.position,
    )
    return Array.from({ length: Math.max(1, here.length - RUN + 1) }, (_, from) => {
      const text = here.slice(from, from + RUN).map((token) => token.text)
      const run = new Bun.CryptoHasher("sha256").update(text.join(" ")).digest("hex").slice(0, 16)
      if (!places.has(run)) places.set(run, new Set())
      places.get(run)!.add(`${file}:${first + from}`)
      return run
    })
  }
  const ofCopy = copies.map((copy) => ({
    copy,
    runs: [...runsAt(copy.firstFile), ...runsAt(copy.secondFile)],
  }))
  return { ofCopy, places }
}

/**
 * One failure for each new copy, with every place of it. A copy is new when one of its runs stands at
 * more places than the baseline says. Of a copy that stands three times, the pair that holds the new
 * place need not be the only one.
 */
function newCopies(root: string, copies: Copy[]): Failure[] {
  const recorded = (
    JSON.parse(readFileSync(join(root, BASELINE), "utf8")) as { runs: Record<string, number> }
  ).runs
  const { ofCopy, places } = runsOf(root, copies)
  const same = (copy: Copy) => `${copy.format} ${copy.fragment.replace(/\s+/g, "")}`
  const fresh = new Set(
    ofCopy
      .filter(({ runs }) => runs.some((run) => places.get(run)!.size > (recorded[run] ?? 0)))
      .map(({ copy }) => same(copy)),
  )
  return [...fresh].map((key) => {
    const pairs = copies.filter((copy) => same(copy) === key)
    const named = new Map(
      pairs
        .flatMap((copy) => [copy.firstFile, copy.secondFile])
        .map((place) => [`${fileOf(place)}:${place.start}`, place]),
    )
    const [first, ...others] = [...named.keys()].sort() as [string, ...string[]]
    const { lines, tokens } = pairs[0]!
    return {
      place: first,
      reason:
        `a copy of ${lines} lines and ${tokens} tokens that ${BASELINE} does not name, ` +
        `also at ${others.join(" and ")}. Write it once, or accept it as "The part quality" in AGENTS.md says.`,
    }
  })
}

const missing = (version: string): Failure => ({
  place: "jscpd",
  reason: `jscpd ${version} is not installed. Run \`bun tools/quality/install.ts\`.`,
})

export function run({ root, versions }: CheckInput): CheckResult {
  const jscpd = toolPath("jscpd", versions)
  if (jscpd === undefined) return { failures: [missing(versions.tools["jscpd"]!.version)], notes: [] }
  try {
    return { failures: newCopies(root, scan(root, jscpd).duplicates), notes: [] }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    return { failures: [{ place: "jscpd", reason }], notes: [] }
  }
}

/** Writes the baseline again from the copies that stand now. It gives the exit code. */
function updateBaseline(root: string): number {
  const versions = readVersions(root)
  const jscpd = toolPath("jscpd", versions)
  if (jscpd === undefined) {
    console.log(missing(versions.tools["jscpd"]!.version).reason)
    return 1
  }
  const { duplicates } = scan(root, jscpd)
  const runs = Object.fromEntries(
    [...runsOf(root, duplicates).places].map(([run, places]) => [run, places.size] as const).sort(),
  )
  // With a line end, as Prettier asks of every .json file.
  writeFileSync(join(root, BASELINE), `${JSON.stringify({ runs }, null, 2)}\n`)
  console.log(`${BASELINE} names the ${duplicates.length} copies of this checkout.`)
  return 0
}

if (import.meta.main) {
  if (process.argv[2] !== "--update-baseline") {
    console.log(
      "bun tools/check/checks/50-quality-duplicates.ts --update-baseline writes the baseline again.",
    )
    process.exit(2)
  }
  process.exit(updateBaseline(join(import.meta.dir, "..", "..", "..")))
}
