import { afterAll, describe, expect, test } from "bun:test"

import { flutterPackagesCopy } from "../../quality/flutter-copy-of-a-test"
import { testNeeding } from "../needs"
import { pathWithout, removeSandboxes, runCheck, runCheckWith } from "../sandbox"
import type { Ran } from "../sandbox"
import { SLOW } from "../slow"

afterAll(removeSandboxes)

const testWithFlutter = testNeeding("flutter")

/** A function with this cyclomatic complexity: one, and one for each `if`. */
const complex = (name: string, complexity: number, mark = "") =>
  [
    `${mark}int ${name}(int value) {`,
    ...Array.from({ length: complexity - 1 }, (_, at) => `  if (value == ${at}) return ${at};`),
    "  return value;",
    "}",
    "",
  ].join("\n")

/** A getter of 21 before its setter, and a local function of 21 before a simple one of the same name. */
const namesakes = [
  "class Trial {",
  "  int seed = 0;",
  complex("unused", 21)
    .replace("int unused(int value)", "int get value")
    .replaceAll("value ==", "seed ==")
    .replace("return value;", "return seed;"),
  "  set value(int next) => seed = next;",
  "}",
  "",
  "void first() {",
  complex("visit", 21),
  "}",
  "",
  "void second() {",
  complex("visit", 1),
  "}",
  "",
].join("\n")

let ran: Ran | undefined
/** One run over one copy, which every test reads. */
const check = () =>
  (ran ??= runCheck(
    flutterPackagesCopy(["52-quality-dart-complexity.ts"], {
      "flutter/pickman/lib/src/trial.dart": [
        complex("tooMuch", 21),
        complex("justAllowed", 20),
        complex("accepted", 21, "// It would do harm to split it.\n// ignore: cyclomatic-complexity\n"),
      ].join("\n"),
      "flutter/gallery/lib/trial.dart": complex("inTheGallery", 21),
      "tools/outside/flutter/lib/trial.dart": complex("inTools", 21),
      "flutter/pickman/lib/src/trial.g.dart": complex("generated", 21),
      "flutter/pickman/test/trial_test.dart": complex("inATest", 21),
    }),
    "quality",
  ))

describe("the gate for the complexity of Dart", () => {
  testWithFlutter(
    "a function of 21 in the product code fails the check, with its place and its name",
    () => {
      expect(check().code).toBe(1)
      for (const [place, name] of [
        ["flutter/pickman/lib/src/trial.dart:1", "tooMuch"],
        ["flutter/gallery/lib/trial.dart:1", "inTheGallery"],
        ["tools/outside/flutter/lib/trial.dart:1", "inTools"],
      ]) {
        expect(check().text).toContain(`${place}: \`${name}\` has a cyclomatic complexity of 21`)
      }
    },
    SLOW,
  )

  testWithFlutter(
    "nothing else fails it: 20, a marked function, a generated file and a test",
    () => {
      expect(check().text.match(/has a cyclomatic complexity/g)).toHaveLength(3)
    },
    SLOW,
  )
})

describe("the gate for the complexity of Dart, for what it must not lose", () => {
  testWithFlutter(
    "a function of 21 is named although a later one in its file has the same name",
    () => {
      const ran = runCheck(
        flutterPackagesCopy(["52-quality-dart-complexity.ts"], {
          "flutter/pickman/lib/src/trial.dart": namesakes,
        }),
        "quality",
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("trial.dart:3: `Trial.value` has a cyclomatic complexity of 21")
      expect(ran.text).toContain("`visit` has a cyclomatic complexity of 21")
      // The third is `first`, which counts the branches of what stands inside it.
      expect(ran.text.match(/has a cyclomatic complexity/g)).toHaveLength(3)
    },
    SLOW,
  )
})

describe("the gate for the complexity of Dart, when it cannot answer", () => {
  testWithFlutter(
    "a file that the settings of the analyzer leave out is read all the same",
    () => {
      const options = "flutter/pickman/analysis_options.yaml"
      const hidden = runCheck(
        flutterPackagesCopy(["52-quality-dart-complexity.ts"], {
          [options]: "analyzer:\n  exclude:\n    - lib/src/trial.dart\n",
          "flutter/pickman/lib/src/trial.dart": complex("hidden", 21),
        }),
        "quality",
      )
      expect(hidden.code).toBe(1)
      expect(hidden.text).toContain(
        "flutter/pickman/lib/src/trial.dart:1: `hidden` has a cyclomatic complexity of 21",
      )
    },
    SLOW,
  )

  test(
    "a PATH without Flutter fails the check and names it",
    () => {
      const ran = runCheckWith(
        flutterPackagesCopy(["52-quality-dart-complexity.ts"], {}),
        pathWithout("flutter"),
        "quality",
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("Flutter is not on the PATH")
    },
    SLOW,
  )
})
