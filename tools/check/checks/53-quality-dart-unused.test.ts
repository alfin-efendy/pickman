import { afterAll, describe, expect } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { flutterPackagesCopy } from "../../quality/flutter-copy-of-a-test"
import { testNeeding } from "../needs"
import { removeSandboxes, ROOT, runCheck } from "../sandbox"
import type { Ran } from "../sandbox"
import { SLOW } from "../slow"

afterAll(removeSandboxes)

const testWithFlutter = testNeeding("flutter")

const LIBRARY = "flutter/pickman/lib/pickman.dart"

const copyWith = (write: Record<string, string>) => flutterPackagesCopy(["53-quality-dart-unused.ts"], write)

let ran: Ran | undefined
/** One run over one copy with every fault, which the tests read. */
const check = () =>
  (ran ??= runCheck(
    copyWith({
      // A new export of the library: one name of the file is shown, the other is not.
      [LIBRARY]: `${readFileSync(join(ROOT, LIBRARY), "utf8")}export 'src/trial_public.dart' show shown;\n`,
      "flutter/pickman/lib/src/trial_public.dart": "int shown() => 1;\n\nint hidden() => 2;\n",
      "flutter/pickman/lib/src/trial.dart": [
        "int usedByTheGallery() => 1;",
        "",
        "int usedByATest() => 2;",
        "",
        "class Nobody {}",
        "",
        "/// Kept for a component to come.",
        "int accepted() => 3;",
        "",
      ]
        .join("\n")
        .replace("/// Kept", "// ignore: unused-code\n/// Kept"),
      "flutter/gallery/lib/trial.dart": [
        "import 'package:pickman/src/trial.dart';",
        "",
        "void main() => usedByTheGallery();",
        "",
      ].join("\n"),
      "flutter/pickman/test/trial_test.dart":
        "import 'package:pickman/src/trial.dart';\n\nvoid main() => usedByATest();\n",
      "flutter/pickman/lib/src/lonely.dart": "// Nothing imports this file.\n",
      "flutter/pickman/lib/src/lonely_too.dart": "// ignore_for_file: unused-files\n",
      "flutter/pickman/lib/src/lonely.g.dart": "int generated() => 1;\n",
    }),
    "quality",
  ))

const named = () =>
  [...check().text.matchAll(/^ {4}(\S+?): .*?(?:`(\w+)`|this file)/gm)].map(
    ([, place, name]) => name ?? place,
  )

describe("the gate for unused Dart", () => {
  testWithFlutter(
    "a declaration that only a test uses, or nothing, fails the check and is named",
    () => {
      expect(check().code).toBe(1)
      expect(check().text).toContain("flutter/pickman/lib/src/trial.dart:3: `usedByATest`")
      expect(check().text).toContain("flutter/pickman/lib/src/trial.dart:5: `Nobody`")
    },
    SLOW,
  )

  testWithFlutter(
    "a file that no product code uses fails the check and is named",
    () => {
      expect(check().text).toMatch(/flutter\/pickman\/lib\/src\/lonely\.dart: .*this file/)
    },
    SLOW,
  )

  testWithFlutter(
    "a name that pickman.dart does not show is not exported",
    () => {
      expect(check().text).toContain("flutter/pickman/lib/src/trial_public.dart:3: `hidden`")
    },
    SLOW,
  )

  testWithFlutter(
    "nothing else is named: what pickman.dart exports, what the gallery uses, what is marked or generated",
    () => {
      expect(named().sort()).toEqual(
        ["Nobody", "flutter/pickman/lib/src/lonely.dart", "hidden", "usedByATest"].sort(),
      )
    },
    SLOW,
  )
})

describe("the gate for unused Dart, on the packages as they are", () => {
  testWithFlutter(
    "passes",
    () => {
      const passed = runCheck(copyWith({}), "quality")
      expect({ code: passed.code, text: passed.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )
})
