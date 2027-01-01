// Duplicated code: a copy in the product code fails, unless .jscpd-baseline.json names it. How long a
// copy is stands in .jscpd.json. jscpd knows a copy by what it says, not by where it stands, and the
// baseline holds how often each one was there.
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

type Place = { name: string; start: number; end: number }
type Copy = {
  format: string
  fragment: string
  lines: number
  tokens: number
  isNew?: boolean
  firstFile: Place
  secondFile: Place
}
type Report = { duplicates: Copy[]; statistics: { formats: Record<string, { sources: number }> } }

/**
 * Runs jscpd over the product code and nothing else, which stands in a folder of its own for the run:
 * jscpd takes folders, and a list of all the files would be too long for a command line on Windows.
 * It gives the report, or throws with the reason why nothing can be said of the copies.
 */
function scan(root: string, jscpd: string, baseline: string, more: string[] = []): Report {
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
      ...["--baseline", baseline],
      ...["--reporters", "json", "--output", join(place, "report")],
      ...more,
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

/**
 * One failure for each new copy, with every place of it. Of a copy that stands three times, jscpd
 * marks one pair as new, which need not be the pair with the new place.
 */
function newCopies(copies: Copy[]): Failure[] {
  const same = (copy: Copy) => `${copy.format} ${copy.fragment.replace(/\s+/g, "")}`
  const fresh = new Set(copies.filter((copy) => copy.isNew).map(same))
  return [...fresh].map((key) => {
    const pairs = copies.filter((copy) => same(copy) === key)
    const places = new Map(
      pairs
        .flatMap((copy) => [copy.firstFile, copy.secondFile])
        .map((place) => [`${fileOf(place)}:${place.start}`, place]),
    )
    const [first, ...others] = [...places.keys()].sort() as [string, ...string[]]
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
    const report = scan(root, jscpd, resolve(root, BASELINE))
    return { failures: newCopies(report.duplicates), notes: [] }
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
  const place = mkdtempSync(join(tmpdir(), "pickman-baseline-"))
  try {
    const written = join(place, BASELINE)
    const report = scan(root, jscpd, written, ["--update-baseline"])
    // With a line end, as Prettier asks of every .json file.
    writeFileSync(join(root, BASELINE), `${readFileSync(written, "utf8").trimEnd()}\n`)
    console.log(`${BASELINE} names the ${report.duplicates.length} copies of this checkout.`)
    return 0
  } finally {
    rmSync(place, { recursive: true, force: true })
  }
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
