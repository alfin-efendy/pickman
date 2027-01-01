// The gate for copies, in copies of the repository. Each holds the tools of this one, with the copies
// that the baseline names, and the files that a test writes beside them.

import { afterEach, describe, expect } from "bun:test"
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { removeSandboxes, ROOT, runCheck, runIn, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import { readVersions } from "../versions"
import { run } from "./50-quality-duplicates"

afterEach(removeSandboxes)

const test = testNeeding("jscpd")

// Five lines of 70 tokens, as jscpd counts them, which TypeScript, Dart and Rust all read.
const LINE = "  sum = sum + a * b - c / d + e;"
const FIVE = [LINE, LINE, LINE, LINE, "  sum = sum + -a + -b + c + d;"]
/** The same five lines with one token less, and the first four of them with all the rest on one. */
const OF_69 = [LINE, LINE, LINE, LINE, "  sum = sum + -a + -b + -c;"]
const FOUR_LINES = [LINE, LINE, LINE, `${LINE} ${FIVE[4]!.trim()}`]

// What stands before and after the lines differs from file to file, so that the copy is the lines.
const one = (lines: string[]) => ["alpha()", ...lines, "omega()", ""].join("\n")
const two = (lines: string[]) => ["let other = 1", ...lines, "return", ""].join("\n")
const svelte = (before: string, script: string) => `${before}\n<script lang="ts">\n${script}</script>\n`

function copy(write: Record<string, string> = {}, name?: string): string {
  const place = sandbox({
    name,
    checks: ["50-quality-duplicates.ts"],
    files: [".gitattributes", ".jscpd.json", ".jscpd-baseline.json"],
    write,
    git: true,
    modules: false,
  })
  // Every file of the applications outside is too short to be read, and they hold the only .svelte
  // files of tools/. The check would say that it read no Svelte, as it does for a wrong setting.
  rmSync(join(place, "tools", "outside"), { recursive: true })
  return place
}

const check = (place: string) => run({ root: place, versions: readVersions(place) })

/** What the check says of a copy of the repository with these files in it. */
const withFiles = (write: Record<string, string>) => check(copy(write))

const clean = { failures: [], notes: [] }

/** Lines that each say something else, so that nothing in them is a copy by itself. */
const distinct = (from: number, to: number) =>
  Array.from(
    { length: to - from },
    (_, line) =>
      `  total${from + line} = total${from + line} + alpha${line} * beta - gamma / delta + eta${from};`,
  )

const writeBaseline = (place: string) =>
  expect(
    runIn(place, ["bun", "tools/check/checks/50-quality-duplicates.ts", "--update-baseline"]),
  ).toMatchObject({ code: 0 })

describe("a new copy of code", () => {
  const LANGUAGES: [string, Record<string, string>, [string, string]][] = [
    [
      "TypeScript",
      { "web/svelte/src/trial/one.ts": one(FIVE), "web/svelte/src/trial/two.ts": two(FIVE) },
      ["web/svelte/src/trial/one.ts:2", "web/svelte/src/trial/two.ts:2"],
    ],
    [
      "Svelte",
      {
        "web/svelte/src/trial/one.svelte": svelte("<p>one</p>", one(FIVE)),
        "web/svelte/src/trial/two.svelte": svelte("<!-- two -->\n<div></div>", two(FIVE)),
      },
      ["web/svelte/src/trial/one.svelte:4", "web/svelte/src/trial/two.svelte:5"],
    ],
    [
      "Dart",
      { "flutter/pickman/lib/one.dart": one(FIVE), "flutter/pickman/lib/two.dart": two(FIVE) },
      ["flutter/pickman/lib/one.dart:2", "flutter/pickman/lib/two.dart:2"],
    ],
    [
      "Rust",
      { "rust/crates/egui/src/one.rs": one(FIVE), "rust/crates/egui/src/two.rs": two(FIVE) },
      ["rust/crates/egui/src/one.rs:2", "rust/crates/egui/src/two.rs:2"],
    ],
  ]

  for (const [language, files, [first, second]] of LANGUAGES) {
    test(
      `of 5 lines and 70 tokens of ${language} fails, and both places are named`,
      () => {
        const { failures } = withFiles(files)
        expect(failures).toHaveLength(1)
        expect(failures[0]!.place).toBe(first)
        expect(failures[0]!.reason).toContain("5 lines and 70 tokens")
        expect(failures[0]!.reason).toContain(second)
      },
      SLOW,
    )
  }

  test(
    "passes with one token less, and on one line less",
    () => {
      const pair = (lines: string[]) =>
        withFiles({ "web/svelte/src/trial/one.ts": one(lines), "web/svelte/src/trial/two.ts": two(lines) })
      expect(pair(OF_69)).toEqual(clean)
      expect(pair(FOUR_LINES)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "of a recorded copy fails, and every place of it is named",
    () => {
      const lines = readFileSync(join(ROOT, "tools/generate/writers/dart.ts"), "utf8").split("\n")
      // The lines of dart.ts that rust.ts holds too, which the baseline names.
      const { failures } = withFiles({ "tools/trial.ts": `${lines.slice(51, 62).join("\n")}\n` })
      expect(failures).toHaveLength(1)
      const said = `${failures[0]!.place} ${failures[0]!.reason}`
      for (const place of [
        "tools/generate/writers/dart.ts:",
        "tools/generate/writers/rust.ts:",
        "tools/trial.ts:",
      ]) {
        expect(said).toContain(place)
      }
    },
    SLOW,
  )

  test(
    "turns `bun run check quality` red",
    () => {
      const place = copy({
        "web/svelte/src/trial/one.ts": one(FIVE),
        "web/svelte/src/trial/two.ts": two(FIVE),
      })
      const ran = runCheck(place, "quality")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("failed  50-quality-duplicates.ts")
      expect(ran.text).toContain("web/svelte/src/trial/two.ts:2")
    },
    SLOW,
  )
})

describe("what passes", () => {
  test(
    "the same copy in a test, in a generated file, below docs/ and below design/",
    () => {
      const elsewhere = [
        "web/svelte/src/trial/one.test.ts",
        "web/gallery/tests/one.ts",
        "flutter/pickman/test/one.dart",
        "rust/crates/egui/tests/it/one.rs",
        "web/svelte/src/trial/look.ts",
        "flutter/pickman/lib/one.g.dart",
        "docs/trial/one.ts",
        "design/trial/one.ts",
      ]
      const write = Object.fromEntries(elsewhere.map((path) => [path, two(FIVE)]))
      expect(withFiles({ ...write, "web/svelte/src/trial/one.ts": one(FIVE) })).toEqual(clean)
    },
    SLOW,
  )

  test(
    "lines added above a recorded copy, and a recorded copy with other line ends",
    () => {
      const place = copy()
      const file = join(place, "tools", "generate", "writers", "dart.ts")
      const source = readFileSync(file, "utf8")
      writeFileSync(file, `// one line more\nconst more = 1\n\n${source}`)
      expect(check(place)).toEqual(clean)
      writeFileSync(file, source.replaceAll("\n", "\r\n"))
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a recorded copy that somebody takes away",
    () => {
      const place = copy()
      rmSync(join(place, "tools", "generate", "writers", "dart.ts"))
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )
})

describe("a recorded copy whose places change", () => {
  test(
    "one of three places is taken away",
    () => {
      const place = copy()
      rmSync(join(place, "tools", "generate", "look", "egui", "motion.ts"))
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  // jscpd pairs the places of a copy in the order of their names.
  test(
    "a file that holds one gets another name",
    () => {
      const place = copy()
      const tools = join(place, "tools")
      renameSync(join(tools, "generate", "look", "egui", "motion.ts"), join(tools, "zzzz.ts"))
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "a comment in it changes, and a piece of it that is too short for a copy is written once more",
    () => {
      const lines = [...distinct(0, 3), "  // the sum", ...distinct(3, 7)]
      const place = copy({ "web/svelte/src/trial/a.ts": one(lines), "web/svelte/src/trial/b.ts": two(lines) })
      writeBaseline(place)
      const changed = lines.map((line) => line.replace("the sum", "another"))
      writeFileSync(join(place, "web/svelte/src/trial/a.ts"), one(changed))
      writeFileSync(join(place, "web/svelte/src/trial/c.ts"), `${lines.slice(0, 3).join("\n")}\n`)
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )
})

describe("the baseline", () => {
  test(
    "is written by --update-baseline, holds no path, and is the same wherever the checkout stands",
    () => {
      const files = { "web/svelte/src/trial/one.ts": one(FIVE), "web/svelte/src/trial/two.ts": two(FIVE) }
      const written = ["pickman-here-", "pickman there "].map((name) => {
        const place = copy(files, name)
        writeBaseline(place)
        expect(check(place)).toEqual(clean)
        return readFileSync(join(place, ".jscpd-baseline.json"), "utf8")
      })
      expect(written[0]).toBe(written[1]!)
      expect(written[0]).not.toMatch(/[/\\]|trial|pickman/)
      expect(written[0]).toEndWith("}\n")
    },
    SLOW,
  )
})

describe("a check that cannot look", () => {
  const pair = { "web/svelte/src/trial/one.ts": one(FIVE), "web/svelte/src/trial/two.ts": two(FIVE) }

  testNeeding("git")(
    "fails on a machine without jscpd, and names the command that installs it",
    () => {
      const place = copy(pair)
      const kept = process.env["PICKMAN"]
      process.env["PICKMAN"] = join(place, "no-tools")
      try {
        const { failures } = check(place)
        expect(failures).toHaveLength(1)
        expect(failures[0]!.reason).toContain("bun tools/quality/install.ts")
      } finally {
        if (kept === undefined) delete process.env["PICKMAN"]
        else process.env["PICKMAN"] = kept
      }
    },
    SLOW,
  )

  const settings = (more: object) =>
    JSON.stringify({ minLines: 5, minTokens: 70, noGitignore: true, ...more })
  const WRONG: [string, Record<string, string>, string][] = [
    ["leaves out every file", { ".jscpd.json": settings({ ignore: ["**/*"] }) }, "read no TypeScript"],
    [
      "finds every file too short",
      { ".jscpd.json": settings({ minTokens: 1_000_000 }) },
      "read no TypeScript",
    ],
    ["leaves out one language", { ".jscpd.json": settings({ ignore: ["**/*.dart"] }) }, "read no Dart"],
    ["cannot be read", { ".jscpd.json": "{ " }, ".jscpd.json"],
  ]
  for (const [what, write, said] of WRONG) {
    test(
      `fails for a setting that ${what}`,
      () => {
        const { failures } = withFiles({ "flutter/pickman/lib/one.dart": one(FIVE), ...write })
        expect(failures.map((failure) => failure.reason).join("\n")).toContain(said)
      },
      SLOW,
    )
  }

  test(
    "fails without its baseline",
    () => {
      const place = copy()
      rmSync(join(place, ".jscpd-baseline.json"))
      const { failures } = check(place)
      expect(failures.map((failure) => failure.reason).join("\n")).toContain(".jscpd-baseline.json")
    },
    SLOW,
  )
})
