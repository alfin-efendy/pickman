import { afterEach, describe, expect, test } from "bun:test"

import { onPath, removeSandboxes, runCheck, sandbox, trialFlutter } from "../sandbox"

afterEach(removeSandboxes)

const sound = "int two() => 2;\n"
const crooked = "int two() => 'two';\n"

const place = (source: string) =>
  sandbox({ checks: ["32-flutter-analyze.ts"], write: trialFlutter(source), git: true })

describe("the check with flutter analyze", () => {
  test("passes while the analyzer finds nothing", () => {
    const ran = runCheck(place(sound), "flutter")
    if (!onPath("flutter")) {
      expect({ flutter: "not on the PATH", named: ran.text.includes("Flutter") }).toEqual({
        flutter: "not on the PATH",
        named: true,
      })
      return
    }
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
  }, 600_000)

  test("a type error in a Dart file fails the check and names the file", () => {
    if (!onPath("flutter")) return
    const ran = runCheck(place(crooked), "flutter")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("lib/trial.dart")
    expect(ran.text.toLowerCase()).toContain("string")
  }, 600_000)
})
