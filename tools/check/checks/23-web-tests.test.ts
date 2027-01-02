import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { removeSandboxes, ROOT, runCheck, runIn, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import type { Share } from "../types"
import { bunTest } from "./23-web-tests"

afterEach(removeSandboxes)

const place = (write: Record<string, string> = {}) =>
  sandbox({ checks: ["23-web-tests.ts"], write, git: true })

const passing = [
  'import { expect, test } from "bun:test"',
  "",
  'test("two and two make four", () => {',
  "  expect(2 + 2).toBe(4)",
  "})",
  "",
].join("\n")

const failing = [
  'import { expect, test } from "bun:test"',
  "",
  'test("two and two make five", () => {',
  "  expect(2 + 2).toBe(5)",
  "})",
  "",
].join("\n")

describe("the check for the tests of TypeScript", () => {
  test(
    "passes while every test passes, and finds a new test by itself",
    () => {
      const ran = runCheck(place({ "web/svelte/src/behavior/trial.test.ts": passing }), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "a failing test fails the check, and names the test and its file",
    () => {
      const ran = runCheck(place({ "web/svelte/src/behavior/trial.test.ts": failing }), "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("two and two make five")
      expect(ran.text).toContain("web/svelte/src/behavior/trial.test.ts")
    },
    SLOW,
  )

  test(
    "a failing test says why: what was expected, what was thrown, or that its time ran out",
    () => {
      const trial = [
        'import { expect, test } from "bun:test"',
        'test("expects", () => expect({ a: 1, b: 3 }).toEqual({ a: 2, b: 3 }))',
        'test("throws", () => {',
        '  console.error("error: not the reason")',
        '  throw new TypeError("no such thing")',
        "})",
        'test("waits", () => new Promise(() => {}), 50)',
        `test("is long", () => { throw new Error("${"word ".repeat(400)}") })`,
        "",
      ].join("\n")
      const ran = runCheck(place({ "tools/a.test.ts": trial }), "web")
      expect(ran.code).toBe(1)
      const said = (name: string) => {
        const start = `tools/a.test.ts: the test "${name}" `
        const line = ran.text.split("\n").find((line) => line.trim().startsWith(start))
        return line?.trim().slice(start.length)
      }
      expect(said("expects")).toBe(
        'fails: expect(received).toEqual(expected) / { / - "a": 2, / + "a": 1, / "b": 3, / } / - Expected - 1 / + Received + 1',
      )
      expect(said("throws")).toBe("fails: TypeError: no such thing")
      expect(said("waits")).toBe("fails: this test timed out after 50ms")
      expect(said("is long")).toStartWith("fails: word word ")
      expect(said("is long")).toEndWith("…")
      expect(said("is long")!.length).toBeLessThan(500)
    },
    SLOW,
  )

  test(
    "a failing test is named once, at its own file, also when Bun lists it again behind many tests",
    () => {
      const many = 'import { test } from "bun:test"\nfor (let i = 0; i < 30; i++) test(`${i}`, () => {})\n'
      const ran = runCheck(place({ "tools/a.test.ts": failing, "web/svelte/src/b.test.ts": many }), "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain('tools/a.test.ts: the test "two and two make five" fails')
      expect(ran.text).toContain("1 failure in")
    },
    SLOW,
  )

  test(
    "a test that cannot even be read fails the check, rather than passing it",
    () => {
      // The import is used, else Bun's transpiler leaves it out and the file holds no test at all.
      const broken = 'import { nothing } from "nowhere"\nconsole.log(nothing)\n'
      const ran = runCheck(place({ "web/svelte/src/behavior/trial.test.ts": broken }), "web")
      expect(ran.code).toBe(1)
      expect(ran.text).not.toContain("no failure")
    },
    SLOW,
  )

  test(
    "a test file that cannot be read is named beside a test that fails",
    () => {
      const ran = runCheck(
        place({
          "web/svelte/src/behavior/trial.test.ts": failing,
          "web/svelte/src/behavior/unread.spec.ts": 'throw new TypeError("nothing to test")\n',
        }),
        "web",
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain('web/svelte/src/behavior/trial.test.ts: the test "two and two make five"')
      expect(ran.text).toContain(
        "web/svelte/src/behavior/unread.spec.ts: this test file cannot be read: nothing to test",
      )
      expect(ran.text).toContain("2 failures in")
    },
    SLOW,
  )

  test(
    "a part with no test yet is a note, not a failure",
    () => {
      const ran = runCheck(place(), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain("note")
    },
    SLOW,
  )
})

/**
 * Every test file that Bun reads, for the whole run or for one share. No test is run: none has the
 * name that is asked for, and the report still names each file with its tests as skipped.
 */
function listed(share?: Share): string[] {
  const folder = mkdtempSync(join(tmpdir(), "pickman-listed-"))
  try {
    const report = join(folder, "report.xml")
    const none = ["-t", "no test has this name", "--reporter=junit", `--reporter-outfile=${report}`]
    runIn(ROOT, [...bunTest(share), ...none])
    const named = readFileSync(report, "utf8").matchAll(/<testsuite [^>]*?\bfile="([^"]+)"/g)
    return [...new Set([...named].map((match) => match[1]!.replaceAll("\\", "/")))].sort()
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}

describe("the shares of the tests of TypeScript", () => {
  test(
    "hold together every test file that the whole run holds, and none twice",
    () => {
      const whole = listed()
      const shares = [1, 2, 3].map((index) => listed({ index, count: 3 }))
      expect(whole).toContain("tools/check/needs.test.ts")
      expect(whole).toContain("web/svelte/src/behavior/spring.test.ts")
      for (const share of shares) expect(share.length).toBeLessThan(whole.length)
      expect(shares.flat().sort()).toEqual(whole)
    },
    SLOW,
  )

  test(
    "run only the tests of their own files, and pass with a note when there is none left",
    () => {
      const where = place({ "tools/a.test.ts": failing, "tools/b.test.ts": passing })
      const share = (of: string) => runCheck(where, "--only", "23-web-tests", "--shard", of)
      const [first, second, third] = [share("1/3"), share("2/3"), share("3/3")]
      expect({ code: first.code, text: first.text }).toMatchObject({ code: 1 })
      expect(first.text).toContain('tools/a.test.ts: the test "two and two make five" fails')
      expect({ code: second.code, text: second.text }).toMatchObject({ code: 0 })
      expect(second.text).not.toContain("has no test of TypeScript")
      expect({ code: third.code, text: third.text }).toMatchObject({ code: 0 })
      expect(third.text).toContain("note  share 3 of 3 has no test of TypeScript")
    },
    SLOW,
  )
})
