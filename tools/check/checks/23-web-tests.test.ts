import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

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
