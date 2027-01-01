// `bun run check --join <folder>` on copies of the repository, with made-up records. The copies hold every
// check, so that one that should not run would be seen, and one component that is built for the web alone.
// They reach no installed package, and no runner starts.

import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, ROOT, runCheck, sandbox } from "./sandbox"
import { SLOW } from "./slow"

afterEach(removeSandboxes)

const { svelte } = JSON.parse(readFileSync(join(ROOT, "versions.json"), "utf8")) as {
  svelte: { oldest: string; newest: string }
}

type Case = { name: string; result: string; reason?: string }

const passed = (name: string): Case => ({ name, result: "passed" })
const failed = (name: string, reason: string): Case => ({ name, result: "failed", reason })

/** A component with two cases, with as little of it as the checks of the web ask for. */
const COMPONENT: Record<string, string> = {
  "design/components/spinner.json": JSON.stringify({
    name: "Spinner",
    platforms: { web: true, flutter: "Not built yet.", egui: "Not built yet." },
    cases: [{ it: "is announced" }, { it: "turns" }],
  }),
  "design/gallery/spinner.json": JSON.stringify({ examples: [{ name: "first" }] }),
  "docs/components/spinner.md": "# Spinner",
  "web/svelte/src/spinner/index.ts": 'export { default as Spinner } from "./spinner.svelte"\n',
  "web/gallery/src/components/spinner/example.svelte": "",
  "web/svelte/docs/spinner.md": "# Spinner",
}

/** What one share of the browser tests writes below build/: a record for all, and one for each Svelte. */
const shareOfWeb = (share: string, cases: Case[]) =>
  Object.fromEntries(
    ["", `svelte-${svelte.oldest}/`, `svelte-${svelte.newest}/`].map((folder) => [
      `shares/${share}/cases/web/${folder}spinner.json`,
      JSON.stringify({ component: "spinner", platform: "web", cases }),
    ]),
  )

/** The generator, which the check of coverage reads, takes the rule of the accent from there. */
const copy = (write: Record<string, string>) =>
  sandbox({ folders: ["web/svelte/src/behavior"], write: { ...COMPONENT, ...write }, modules: false })

/** The checks that have run, by their file names, in the order of the output. */
const ran = (text: string) =>
  [...text.matchAll(/^ {2}(?:ok|failed) {2}(\S+\.ts) \(/gm)].map((found) => found[1])

describe("bun run check --join", () => {
  test(
    "passes when two shares hold every case together, and runs only the checks of the part that read them",
    () => {
      // Both shares write a file of the same name, with different cases in it.
      const place = copy({
        ...shareOfWeb("1", [passed("is announced")]),
        ...shareOfWeb("the other one", [passed("turns")]),
      })
      const joined = runCheck(place, "web", "--join", "shares")
      expect({ code: joined.code, text: joined.text }).toMatchObject({ code: 0 })
      expect(ran(joined.text)).toEqual(["29-web-cases.ts", "29-web-coverage.ts"])
    },
    SLOW,
  )

  test(
    "fails for a case that no share recorded, and names it",
    () => {
      const place = copy({ ...shareOfWeb("1", [passed("is announced")]), ...shareOfWeb("2", []) })
      const joined = runCheck(place, "web", "--join", "shares")
      expect(joined.code).toBe(1)
      expect(joined.text).toContain('Spinner "turns" did not run on the web')
      expect(joined.text).toContain('the case "turns" did not run')
      expect(joined.text).not.toContain('"is announced"')
    },
    SLOW,
  )

  for (const [first, second] of [
    [passed("turns"), failed("turns", "it stood still")],
    [failed("turns", "it stood still"), passed("turns")],
  ] as const)
    test(
      `counts a case as failed that share 1 recorded as ${first.result} and share 2 as ${second.result}`,
      () => {
        const place = copy({
          ...shareOfWeb("1", [passed("is announced"), first]),
          ...shareOfWeb("2", [second]),
        })
        const joined = runCheck(place, "web", "--join", "shares")
        expect(joined.code).toBe(1)
        expect(joined.text).toContain(
          `Spinner "turns" failed on the web with Svelte ${svelte.oldest}: it stood still`,
        )
      },
      SLOW,
    )

  test(
    "does not count what an earlier run wrote below build/",
    () => {
      const old = { component: "spinner", platform: "web", cases: [passed("is announced"), passed("turns")] }
      const place = copy({
        "build/cases/web/spinner.json": JSON.stringify(old),
        "build/cases/web/svelte-0.0.0/spinner.json": JSON.stringify(old),
        ...shareOfWeb("1", [passed("is announced")]),
      })
      const joined = runCheck(place, "web", "--join", "shares")
      expect(joined.code).toBe(1)
      expect(joined.text).toContain('the case "turns" did not run')
      expect(existsSync(join(place, "build/cases/web/svelte-0.0.0"))).toBe(false)
    },
    SLOW,
  )

  test(
    "without a part, runs the seven checks that read records, and no other",
    () => {
      const place = copy(shareOfWeb("1", [passed("is announced"), passed("turns")]))
      const joined = runCheck(place, "--join", "shares")
      expect({ code: joined.code, text: joined.text }).toMatchObject({ code: 0 })
      expect(ran(joined.text).sort()).toEqual([
        "29-web-cases.ts",
        "29-web-coverage.ts",
        "38-flutter-cases.ts",
        "39-flutter-coverage.ts",
        "48-rust-cases.ts",
        "49-rust-coverage.ts",
        "49-rust-sweeps.ts",
      ])
    },
    SLOW,
  )

  /** What one share of the tests of egui writes of its sweeps, with a fault in the first if it has one. */
  const sweeps = (share: string, fault?: string) =>
    Object.fromEntries(
      ["rest", "size", "leaks"].map((name) => [
        `shares/${share}/sweeps/egui/${name}.json`,
        JSON.stringify({
          examples: 3,
          leftOut: 0,
          failures: fault && name === "rest" ? [{ page: "spinner", example: "first", fault }] : [],
        }),
      ]),
    )
  const GALLERY_OF_EGUI = { "rust/gallery/src/pages/tokens.rs": "" }

  test(
    "takes the sweeps of the share that ran them",
    () => {
      const place = copy({ ...GALLERY_OF_EGUI, ...sweeps("1"), "shares/2/cases/egui/none.txt": "" })
      const joined = runCheck(place, "rust", "--join", "shares")
      expect({ code: joined.code, text: joined.text }).toMatchObject({ code: 0 })
      expect(joined.text).toContain("3 examples of the egui gallery come to rest")
    },
    SLOW,
  )

  test(
    "keeps the faults of a sweep that two shares wrote",
    () => {
      const place = copy({ ...GALLERY_OF_EGUI, ...sweeps("1", "it keeps moving"), ...sweeps("2") })
      const joined = runCheck(place, "rust", "--join", "shares")
      expect(joined.code).toBe(1)
      expect(joined.text).toContain("it keeps moving")
    },
    SLOW,
  )

  test(
    "fails for a record that cannot be read, and names its file",
    () => {
      const place = copy({
        ...shareOfWeb("1", [passed("is announced"), passed("turns")]),
        "shares/2/cases/web/spinner.json": "{",
      })
      const joined = runCheck(place, "web", "--join", "shares")
      expect(joined.code).toBe(1)
      expect(joined.text).toContain("shares/2/cases/web/spinner.json")
    },
    SLOW,
  )

  const refused = (args: string[], fault: string) => () => {
    const joined = runCheck(copy(shareOfWeb("1", [])), ...args)
    expect({ code: joined.code, text: joined.text }).toMatchObject({ code: 2 })
    expect(joined.text).toContain(fault)
    expect(ran(joined.text)).toEqual([])
  }

  test(
    "refuses a folder that does not exist",
    refused(["--join", "nowhere"], "--join: nowhere is no folder"),
    SLOW,
  )
  test(
    "refuses a file instead of a folder",
    refused(["--join", "versions.json"], "--join: versions.json is no folder"),
    SLOW,
  )
  test("refuses to stand without a folder", refused(["--join"], "--join needs the folder"), SLOW)
  test(
    "refuses --only beside it",
    refused(["--only", "29-web-cases", "--join", "shares"], "--only stands alone, without --join"),
    SLOW,
  )
})
