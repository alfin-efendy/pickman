import { afterEach, describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { pathWithout, removeSandboxes, runCheck, runCheckWith, said, sandbox, trialFlutter } from "../sandbox"
import { fromFlutterTest } from "./33-flutter-tests"

afterEach(removeSandboxes)

const testWithFlutter = testNeeding("flutter")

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

/** One failing test of each kind: a plain one, and a widget test as nearly every one of the kit is. */
const failing = [
  "import 'package:flutter/widgets.dart';",
  "import 'package:flutter_test/flutter_test.dart';",
  "import 'package:trial/trial.dart';",
  "",
  "void main() {",
  "  test('two is three', () {",
  "    expect(two(), 3);",
  "  });",
  "  testWidgets('a widget shows its text', (tester) async {",
  "    await tester.pumpWidget(const Text('one', textDirection: TextDirection.ltr));",
  "    expect(find.text('two'), findsOneWidget);",
  "  });",
  "}",
  "",
].join("\n")

const place = (test?: string, write: Record<string, string> = {}) =>
  sandbox({
    checks: ["33-flutter-tests.ts"],
    write: { ...trialFlutter(source, test === undefined ? {} : { test }), ...write },
    git: true,
  })

describe("the check for the tests of Dart", () => {
  testWithFlutter(
    "passes while every test of a package passes",
    () => {
      const ran = runCheck(place(passing), "flutter")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    600_000,
  )

  testWithFlutter(
    "a failing test and a failing widget test fail the check, each with its name and its file",
    () => {
      const ran = runCheck(place(failing), "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain('flutter/trial/test/trial_test.dart: the test "two is three" fails')
      expect(ran.text).toContain(
        'flutter/trial/test/trial_test.dart: the test "a widget shows its text" fails',
      )
      expect(ran.text).toContain("2 failures in")
    },
    600_000,
  )

  testWithFlutter(
    "a test file that cannot be loaded fails the check and is named",
    () => {
      const broken = "import 'nowhere.dart';\n\nvoid main() => nothing();\n"
      const ran = runCheck(place(passing, { "flutter/trial/test/broken_test.dart": broken }), "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("flutter/trial/test/broken_test.dart: this test file cannot be loaded")
    },
    600_000,
  )

  testWithFlutter(
    "a package with no test yet is a note, not a failure",
    () => {
      const ran = runCheck(place(), "flutter")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain("note")
    },
    600_000,
  )

  test("what an earlier run wrote of the cases is gone, also when no test can run", () => {
    const old = "build/cases/flutter/spinner.json"
    const where = place(passing, { [old]: "{}" })
    runCheckWith(where, pathWithout("flutter"), "flutter")
    expect(existsSync(join(where, old))).toBe(false)
  }, 600_000)

  test("a PATH without Flutter fails the check and names it", () => {
    const ran = runCheckWith(place(passing), pathWithout("flutter"), "flutter")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("Flutter is not on the PATH")
  }, 600_000)
})

describe("what flutter test writes of a failing test", () => {
  /** The events of one failing test, with the path of its file as the system writes it. */
  const events = (path: string, test: Record<string, unknown>) =>
    [
      { suite: { id: 0, platform: "vm", path }, type: "suite", time: 0 },
      { test: { id: 5, suiteID: 0, groupIDs: [4], ...test }, type: "testStart", time: 1 },
      { testID: 5, error: "Test failed.", stackTrace: "", isFailure: false, type: "error", time: 2 },
      { testID: 5, result: "error", skipped: false, hidden: false, type: "testDone", time: 3 },
      { success: false, type: "done", time: 4 },
    ]
      .map((event) => JSON.stringify(event))
      .join("\n")

  /** What a widget test says of itself: `url` lies in flutter_test, `root_url` in its own file. */
  const widget = (rootUrl: string) => ({
    name: "the theme changes",
    line: 174,
    column: 5,
    url: "package:flutter_test/src/widget_tester.dart",
    root_line: 6,
    root_column: 3,
    root_url: rootUrl,
  })

  const failure = [
    { place: "flutter/pickman/test/theme_test.dart", reason: 'the test "the theme changes" fails' },
  ]

  test("a widget test has the place of its own file on Linux", () => {
    const path = "/home/somebody/pickman/flutter/pickman/test/theme_test.dart"
    const text = events(path, widget(`file://${path}`))
    expect(fromFlutterTest(said(1, text), "/home/somebody/pickman", "flutter/pickman")).toEqual(failure)
  })

  test("a widget test has the place of its own file on Windows, with a space in the path", () => {
    const text = events(
      "D:/my kits/pickman/flutter/pickman/test/theme_test.dart",
      widget("file:///D:/my%20kits/pickman/flutter/pickman/test/theme_test.dart"),
    )
    expect(fromFlutterTest(said(1, text), "D:\\my kits\\pickman", "flutter/pickman")).toEqual(failure)
  })

  test("a plain test has the place of its own file on Linux", () => {
    const path = "/home/somebody/pickman/flutter/pickman/test/theme_test.dart"
    const text = events(path, { name: "the theme changes", line: 6, column: 3, url: `file://${path}` })
    expect(fromFlutterTest(said(1, text), "/home/somebody/pickman", "flutter/pickman")).toEqual(failure)
  })
})
