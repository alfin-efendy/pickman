import { afterEach, describe, expect, test } from "bun:test"
import { writeFileSync } from "node:fs"
import { join } from "node:path"

import { flutterPackagesCopy } from "../../quality/flutter-copy-of-a-test"
import { testNeeding } from "../needs"
import { pathWithout, removeSandboxes, runCheck, runCheckWith, said, sandbox, trialFlutter } from "../sandbox"
import { fromAnalyzer } from "./32-flutter-analyze"

afterEach(removeSandboxes)

const testWithFlutter = testNeeding("flutter")

const sound = "int two() => 2;\n"
const crooked = "int two() => 'two';\n"

const place = (source: string) =>
  sandbox({ checks: ["32-flutter-analyze.ts"], write: trialFlutter(source), git: true })

describe("the check with flutter analyze", () => {
  testWithFlutter(
    "passes while the analyzer finds nothing",
    () => {
      const ran = runCheck(place(sound), "flutter")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    600_000,
  )

  testWithFlutter(
    "a type error in a Dart file fails the check and names the file and the line",
    () => {
      const ran = runCheck(place(crooked), "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("flutter/trial/lib/trial.dart:1:14: error: A value of type 'String'")
    },
    600_000,
  )

  testWithFlutter(
    "a type error in a file that git does not track is a note that names the file",
    () => {
      const where = place(sound)
      writeFileSync(join(where, "flutter", "trial", "lib", "loose.dart"), "int three() => 'three';\n")
      const ran = runCheck(where, "flutter")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toMatch(/note {2}flutter\/trial\/lib\/loose\.dart.*git does not track/)
    },
    600_000,
  )

  testWithFlutter(
    "a finding of flutter_lints in either package of the kit fails the check and names it",
    () => {
      const braceless = "int one(int value) {\n  if (value > 0)\n    return value;\n  return 1;\n}\n"
      const ran = runCheck(
        flutterPackagesCopy(["32-flutter-analyze.ts"], {
          "flutter/pickman/lib/src/trial.dart": braceless,
          "flutter/gallery/lib/trial.dart": braceless,
        }),
        "flutter",
      )
      expect(ran.code).toBe(1)
      for (const place of ["flutter/pickman/lib/src/trial.dart", "flutter/gallery/lib/trial.dart"]) {
        expect(ran.text).toMatch(new RegExp(`${place}:3:5: info: .*curly_braces_in_flow_control_structures`))
      }
    },
    600_000,
  )

  test("a PATH without Flutter fails the check and names it", () => {
    const ran = runCheckWith(place(sound), pathWithout("flutter"), "flutter")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("Flutter is not on the PATH")
  }, 600_000)
})

describe("what flutter analyze writes of its findings", () => {
  const read = (code: number, text: string) =>
    fromAnalyzer(said(code, text), "/home/somebody/pickman", "flutter/pickman")

  const findings = [
    {
      file: "flutter/pickman/lib/src/theme/theme.dart",
      at: "12:5",
      reason: "error: A value - here • there - of type 'String' (return_of_invalid_type)",
    },
    {
      file: "flutter/pickman/test/theme_test.dart",
      at: "3:8",
      reason: "info: Unused import (unused_import)",
    },
  ]
  const written = (separator: string, slash: string, end: string) =>
    [
      "Analyzing pickman...                                            ",
      "",
      `  error ${separator} A value - here • there - of type 'String' ${separator} lib${slash}src${slash}theme${slash}theme.dart:12:5 ${separator} return_of_invalid_type`,
      `   info ${separator} Unused import ${separator} test${slash}theme_test.dart:3:8 ${separator} unused_import`,
      "",
      end,
      "",
    ].join("\n")

  test("is read as Linux writes it", () => {
    const text = written("•", "/", "2 issues found. (ran in 1.2s)")
    expect(read(1, text)).toEqual({ findings, failures: [] })
  })

  test("is read as Windows writes it", () => {
    const text = written("-", "\\", "2 issues found. (ran in 1.2s)")
    expect(read(1, text)).toEqual({ findings, failures: [] })
  })

  test("a finding that cannot be read stays a failure, beside those that can", () => {
    const three = read(1, written("•", "/", "3 issues found. (ran in 1.2s)"))
    expect(three.findings).toEqual(findings)
    expect(three.failures.map((failure) => failure.place)).toEqual(["flutter/pickman"])
  })

  test("an analyzer that breaks down after its findings stays a failure", () => {
    const gone = read(255, written("•", "/", "The analysis server went away"))
    expect(gone.failures.map((failure) => failure.place)).toEqual(["flutter/pickman"])
    expect(gone.failures[0]?.reason).toContain("The analysis server went away")
  })
})
