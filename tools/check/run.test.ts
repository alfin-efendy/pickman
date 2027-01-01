import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, sandbox, trialCheck } from "./sandbox"
import { SLOW } from "./slow"

afterEach(removeSandboxes)

/** A copy whose only checks are the trial ones a test writes. */
const withChecks = (checks: Record<string, string>) => sandbox({ checks: [], write: checks })

const clean = (part: string) => trialCheck(part, "return { failures: [], notes: [] }")
/** A check that says when it runs, for the tests in which no check may run. */
const loud = (part: string) =>
  trialCheck(part, 'console.log("a trial check ran")\n  return { failures: [], notes: [] }')
/** The seconds that the line of a check names beside its name. */
const secondsOf = (text: string, file: string) =>
  Number(new RegExp(`^  (?:ok|failed)  ${file} \\((\\d+\\.\\d) s\\)$`, "m").exec(text)?.[1])
const fails = (part: string, place: string, reason: string) =>
  trialCheck(part, `return { failures: [{ place: "${place}", reason: "${reason}" }], notes: [] }`)

describe("bun run check", () => {
  test(
    "names the five parts and ends with exit code 0 when no check fails",
    () => {
      const place = withChecks({
        "tools/check/checks/10-design-trial.ts": clean("design"),
        "tools/check/checks/20-web-trial.ts": clean("web"),
        "tools/check/checks/30-flutter-trial.ts": clean("flutter"),
        "tools/check/checks/40-rust-trial.ts": clean("rust"),
        "tools/check/checks/50-quality-trial.ts": clean("quality"),
      })
      const ran = runCheck(place)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      for (const part of ["design", "web", "flutter", "rust", "quality"]) {
        expect({ part, named: ran.text.includes(part) }).toEqual({ part, named: true })
      }
      expect(ran.text).toContain("no failure in 5 checks of 5 parts")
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
    "a name that is no part is answered with the five parts and exit code 2",
    () => {
      const place = withChecks({ "tools/check/checks/20-web-trial.ts": clean("web") })
      const ran = runCheck(place, "nowhere")
      expect(ran.code).toBe(2)
      expect(ran.text).toContain("nowhere")
      expect(ran.text).toContain("design")
    },
    SLOW,
  )

  test(
    "a part without a check says so and ends with exit code 0",
    () => {
      const place = withChecks({ "tools/check/checks/20-web-trial.ts": loud("web") })
      const ran = runCheck(place, "quality")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain("quality\n  ok  no check of this part yet")
      expect(ran.text).not.toContain("a trial check ran")
    },
    SLOW,
  )

  test(
    "names beside each check the seconds from its start to its end",
    () => {
      const place = withChecks({
        "tools/check/checks/20-web-waits.ts": trialCheck(
          "web",
          "await Bun.sleep(2000)\n  return { failures: [], notes: [] }",
          { async: true },
        ),
        "tools/check/checks/21-web-quick.ts": clean("web"),
      })
      const ran = runCheck(place, "web")
      expect(secondsOf(ran.text, "20-web-waits.ts")).toBeGreaterThanOrEqual(2)
      // The check behind it does not count the time of the one before it.
      expect(secondsOf(ran.text, "21-web-quick.ts")).toBeLessThan(2)
    },
    SLOW,
  )

  // The parts run side by side, on one thread: a check must not be billed for one of another part.
  const beside =
    (quick: string, options: { async?: boolean } = {}) =>
    () => {
      const place = withChecks({
        "tools/check/checks/10-design-quick.ts": trialCheck("design", quick, options),
        "tools/check/checks/20-web-slow.ts": trialCheck(
          "web",
          "Bun.sleepSync(2000)\n  return { failures: [], notes: [] }",
        ),
      })
      const ran = runCheck(place)
      expect(secondsOf(ran.text, "20-web-slow.ts")).toBeGreaterThanOrEqual(2)
      expect(secondsOf(ran.text, "10-design-quick.ts")).toBeLessThan(2)
    }

  test(
    "does not count the check of another part into the seconds of a check",
    beside("return { failures: [], notes: [] }"),
    SLOW,
  )

  test(
    "does not count the check of another part into the seconds of a check that waits",
    beside("await Bun.sleep(100)\n  return { failures: [], notes: [] }", { async: true }),
    SLOW,
  )

  test(
    "a check that breaks down still gets its seconds",
    () => {
      const place = withChecks({
        "tools/check/checks/20-web-trial.ts": trialCheck(
          "web",
          'await Bun.sleep(300)\n  throw new Error("the trial check broke down")',
          { async: true },
        ),
      })
      const ran = runCheck(place, "web")
      expect(secondsOf(ran.text, "20-web-trial.ts")).toBeGreaterThanOrEqual(0.3)
    },
    SLOW,
  )
})

describe("bun run check --only", () => {
  /** Two checks of one part: the one says nothing, the other has a failure. */
  const two = () =>
    withChecks({
      "tools/check/checks/20-web-sound.ts": clean("web"),
      "tools/check/checks/21-web-faulty.ts": fails("web", "web/faulty", "a trial failure"),
    })

  test(
    "runs the one check alone and ends with exit code 0 when it finds nothing",
    () => {
      const ran = runCheck(two(), "--only", "20-web-sound")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(secondsOf(ran.text, "20-web-sound.ts")).toBeGreaterThanOrEqual(0)
      expect(ran.text).not.toContain("21-web-faulty")
      expect(ran.text).not.toContain("a trial failure")
      expect(ran.text).toContain("no failure in 1 check.")
    },
    SLOW,
  )

  test(
    "ends with exit code 1 when that check finds something",
    () => {
      const ran = runCheck(two(), "--only", "21-web-faulty")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("web/faulty: a trial failure")
      expect(ran.text).not.toContain("20-web-sound")
      expect(ran.text).toContain("1 failure in 1 check.")
    },
    SLOW,
  )

  const refused = (args: string[], fault: string) => () => {
    const ran = runCheck(withChecks({ "tools/check/checks/20-web-trial.ts": loud("web") }), ...args)
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 2 })
    expect(ran.text).toContain(fault)
    expect(ran.text).not.toContain("a trial check ran")
  }

  test(
    "refuses a check that does not exist with exit code 2, and runs none",
    refused(["--only", "99-web-nowhere"], "99-web-nowhere is no check"),
    SLOW,
  )

  test(
    "refuses a part beside it with exit code 2, and runs no check",
    refused(["web", "--only", "20-web-trial"], "--only stands alone, without web"),
    SLOW,
  )

  test(
    "refuses to stand without the name of a check, and runs none",
    refused(["--only"], "--only needs the name of a check"),
    SLOW,
  )
})

describe("bun run check --shard", () => {
  /** A check that can be split and says which share it was given, and one that cannot. */
  const checks = () =>
    withChecks({
      "tools/check/checks/20-web-split.ts": `${trialCheck(
        "web",
        'return { failures: [], notes: [`share ${JSON.stringify(input.share) ?? "of nothing"}`] }',
      )}export const splits = true\n`,
      "tools/check/checks/21-web-whole.ts": loud("web"),
    })

  test(
    "gives the check its share and names it",
    () => {
      const ran = runCheck(checks(), "--only", "20-web-split", "--shard", "2/3")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain('share {"index":2,"count":3}')
      expect(ran.text).toContain("share 2 of 3")
    },
    SLOW,
  )

  test(
    "without it, the check is given no share",
    () => {
      expect(runCheck(checks(), "--only", "20-web-split").text).toContain("share of nothing")
    },
    SLOW,
  )

  const refused = (args: string[], fault: string) => () => {
    const ran = runCheck(checks(), ...args)
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 2 })
    expect(ran.text).toContain(fault)
    expect(ran.text).not.toContain("a trial check ran")
    expect(ran.text).not.toContain("note  share")
  }

  for (const share of ["0/2", "3/2", "1/0", "2", "a/b", "1/2/3"])
    test(
      `refuses the share ${share} with exit code 2, and runs no check`,
      refused(["--only", "20-web-split", "--shard", share], `${share} is no share`),
      SLOW,
    )

  test(
    "refuses to stand without a share",
    refused(["--only", "20-web-split", "--shard"], "--shard needs a share"),
    SLOW,
  )

  test("refuses to stand without --only", refused(["--shard", "1/2"], "--shard needs --only"), SLOW)

  test(
    "refuses a check that cannot be split",
    refused(["--only", "21-web-whole", "--shard", "1/2"], "21-web-whole cannot be split"),
    SLOW,
  )
})
