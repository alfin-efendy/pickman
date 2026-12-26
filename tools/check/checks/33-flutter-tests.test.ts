import { afterEach, describe, expect, test } from "bun:test"

import { onPath, removeSandboxes, runCheck, sandbox, trialFlutter } from "../sandbox"

afterEach(removeSandboxes)

const source = "int two() => 2;\n"

const passing = [
  "import 'package:flutter_test/flutter_test.dart';",
  "import 'package:trial/trial.dart';",
  "",
  "void main() {",
  "  test('two is two', () {",
  "    expect(two(), 2);",
  "  });",
  "}",
  "",
].join("\n")

const failing = [
  "import 'package:flutter_test/flutter_test.dart';",
  "import 'package:trial/trial.dart';",
  "",
  "void main() {",
  "  test('two is three', () {",
  "    expect(two(), 3);",
  "  });",
  "}",
  "",
].join("\n")

const place = (test?: string) =>
  sandbox({
    checks: ["33-flutter-tests.ts"],
    write: trialFlutter(source, test === undefined ? {} : { test }),
    git: true,
  })

describe("the check for the tests of Dart", () => {
  test("passes while every test of a package passes", () => {
    const ran = runCheck(place(passing), "flutter")
    if (!onPath("flutter")) {
      expect({ flutter: "not on the PATH", named: ran.text.includes("Flutter") }).toEqual({
        flutter: "not on the PATH",
        named: true,
      })
      return
    }
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
  }, 600_000)

  test("a failing test fails the check, and names the test and its file", () => {
    if (!onPath("flutter")) return
    const ran = runCheck(place(failing), "flutter")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("two is three")
    expect(ran.text).toContain("test/trial_test.dart")
  }, 600_000)

  test("a package with no test yet is a note, not a failure", () => {
    const ran = runCheck(place(), "flutter")
    if (!onPath("flutter")) return
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).toContain("note")
  }, 600_000)
})
