import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, sandbox, trialCheck } from "./sandbox"
import { SLOW } from "./slow"

afterEach(removeSandboxes)

/** A copy whose only checks are the trial ones a test writes. */
const withChecks = (checks: Record<string, string>) => sandbox({ checks: [], write: checks })

const clean = (part: string) => trialCheck(part, "return { failures: [], notes: [] }")
const fails = (part: string, place: string, reason: string) =>
  trialCheck(part, `return { failures: [{ place: "${place}", reason: "${reason}" }], notes: [] }`)

describe("bun run check", () => {
  test(
    "names the four parts and ends with exit code 0 when no check fails",
    () => {
      const place = withChecks({
        "tools/check/checks/10-design-trial.ts": clean("design"),
        "tools/check/checks/20-web-trial.ts": clean("web"),
        "tools/check/checks/30-flutter-trial.ts": clean("flutter"),
        "tools/check/checks/40-rust-trial.ts": clean("rust"),
      })
      const ran = runCheck(place)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      for (const part of ["design", "web", "flutter", "rust"]) {
        expect({ part, named: ran.text.includes(part) }).toEqual({ part, named: true })
      }
      expect(ran.text).toContain("no failure")
    },
    SLOW,
  )

  test(
    "lists each failure with its place and its reason, and ends with exit code 1",
    () => {
      const place = withChecks({
        "tools/check/checks/10-design-trial.ts": fails(
          "design",
          "design/tokens/base.tokens.json",
          "a trial failure",
        ),
        "tools/check/checks/20-web-trial.ts": clean("web"),
      })
      const ran = runCheck(place)
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("design/tokens/base.tokens.json: a trial failure")
      expect(ran.text).toContain("1 failure")
    },
    SLOW,
  )

  test(
    "with a part behind it, it runs that part only and says so",
    () => {
      const place = withChecks({
        "tools/check/checks/10-design-trial.ts": fails(
          "design",
          "design/tokens/base.tokens.json",
          "a trial failure",
        ),
        "tools/check/checks/20-web-trial.ts": clean("web"),
      })
      const ran = runCheck(place, "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain("web")
      expect(ran.text).toContain("the part web only")
      expect(ran.text).not.toContain("a trial failure")
      expect(ran.text).not.toContain("flutter")
    },
    SLOW,
  )

  test(
    "runs the checks of a part in the order of their file names",
    () => {
      const place = withChecks({
        "tools/check/checks/20-web-second.ts": fails("web", "second", "ran"),
        "tools/check/checks/10-web-first.ts": fails("web", "first", "ran"),
        "tools/check/checks/30-web-third.ts": fails("web", "third", "ran"),
      })
      const ran = runCheck(place, "web")
      expect(ran.code).toBe(1)
      expect([ran.text.indexOf("first"), ran.text.indexOf("second"), ran.text.indexOf("third")]).toEqual(
        [ran.text.indexOf("first"), ran.text.indexOf("second"), ran.text.indexOf("third")].sort(
          (a, b) => a - b,
        ),
      )
    },
    SLOW,
  )

  test(
    "a note is printed under its part and does not change the exit code",
    () => {
      const place = withChecks({
        "tools/check/checks/20-web-trial.ts": trialCheck(
          "web",
          'return { failures: [], notes: ["the trial check left WebKit out"] }',
        ),
      })
      const ran = runCheck(place, "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      const lines = ran.text.split("\n")
      const part = lines.findIndex((line) => line.trim() === "web")
      const note = lines.findIndex((line) => line.includes("the trial check left WebKit out"))
      expect({ part: part >= 0, note: note > part }).toEqual({ part: true, note: true })
    },
    SLOW,
  )

  test(
    "the output of a part appears under the name of that part, also when parts run at the same time",
    () => {
      // The slow part is named first and answers last: its lines still stand under its own name.
      const place = withChecks({
        "tools/check/checks/10-design-slow.ts": trialCheck(
          "design",
          'await Bun.sleep(400)\n  return { failures: [{ place: "design/slow", reason: "the slow part" }], notes: [] }',
          { async: true },
        ),
        "tools/check/checks/20-web-quick.ts": fails("web", "web/quick", "the quick part"),
      })
      const ran = runCheck(place)
      expect(ran.code).toBe(1)
      const lines = ran.text.split("\n").map((line) => line.trimEnd())
      const under = (part: string, place: string) => {
        const heading = lines.findIndex((line) => line.trim() === part)
        const entry = lines.findIndex((line) => line.includes(place))
        const next = lines.findIndex(
          (line, index) => index > heading && /^\S/.test(line) && line.trim() !== part,
        )
        return heading >= 0 && entry > heading && (next < 0 || entry < next)
      }
      expect({ design: under("design", "design/slow"), web: under("web", "web/quick") }).toEqual({
        design: true,
        web: true,
      })
    },
    SLOW,
  )

  test(
    "a check that breaks down is a failure that names the check, never a part left out",
    () => {
      const place = withChecks({
        "tools/check/checks/20-web-trial.ts": trialCheck(
          "web",
          'throw new Error("the trial check broke down")',
        ),
      })
      const ran = runCheck(place, "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("20-web-trial.ts")
      expect(ran.text).toContain("the trial check broke down")
    },
    SLOW,
  )

  test(
    "a name that is no part is answered with the four parts and exit code 2",
    () => {
      const place = withChecks({ "tools/check/checks/20-web-trial.ts": clean("web") })
      const ran = runCheck(place, "nowhere")
      expect(ran.code).toBe(2)
      expect(ran.text).toContain("nowhere")
      expect(ran.text).toContain("design")
    },
    SLOW,
  )
})
