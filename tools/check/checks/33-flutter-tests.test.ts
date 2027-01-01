import { afterEach, describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { basename, join } from "node:path"

import { testNeeding } from "../needs"
import {
  pathWithout,
  removeSandboxes,
  runCheck,
  runCheckWith,
  runIn,
  said,
  sandbox,
  trialFlutter,
} from "../sandbox"
import type { Share } from "../types"
import { flutterTest, fromFlutterTest } from "./33-flutter-tests"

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

/** A test file with these tests, each of which passes. */
const holding = (...names: string[]) =>
  [
    "import 'package:flutter_test/flutter_test.dart';",
    "",
    "void main() {",
    "  group('of a group', () {",
    ...names.map((name) => `    test('${name}', () {});`),
    "  });",
    "}",
    "",
  ].join("\n")

/** Every test that ran in a package, by its file and its name, as the events of the Flutter runner say. */
function ranIn(where: string, unit: string, share?: Share): string[] {
  const ran = runIn(join(where, "flutter", unit), flutterTest(share))
  const said = ran.out
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line))
  const files = new Map(said.flatMap(({ suite }) => (suite ? [[suite.id, basename(suite.path)]] : [])))
  const tests = new Map(
    said.flatMap((event) => (event.type === "testStart" ? [[event.test.id, event.test]] : [])),
  )
  return said
    .filter((event) => event.type === "testDone" && event.hidden === false)
    .map(({ testID }) => `${unit}/${files.get(tests.get(testID).suiteID)}: ${tests.get(testID).name}`)
    .sort()
}

describe("the shares of the tests of Dart", () => {
  testWithFlutter(
    "hold together every test of every package that the whole run holds, and none twice",
    () => {
      // A second package, which imports nothing of its own, and a file with a single test.
      const where = place(holding("one", "two", "three", "four", "five"), {
        "flutter/trial/test/single_test.dart": holding("alone"),
        "flutter/other/pubspec.yaml": trialFlutter(source)["flutter/trial/pubspec.yaml"]!,
        "flutter/other/test/other_test.dart": holding("six", "seven"),
      })
      const all = (share?: Share) => ["trial", "other"].flatMap((unit) => ranIn(where, unit, share)).sort()
      const whole = all()
      const shares = [all({ index: 1, count: 2 }), all({ index: 2, count: 2 })]
      expect(whole).toHaveLength(8)
      for (const share of shares) expect(share.length).toBeLessThan(whole.length)
      expect(shares.flat().sort()).toEqual(whole)
    },
    600_000,
  )

  testWithFlutter(
    "the share that holds a failing test fails with its file and its name, and the other passes",
    () => {
      const where = place(
        holding("one").replace("  });\n}", "    test('two is three', () => expect(2, 3));\n  });\n}"),
      )
      const share = (of: string) => runCheck(where, "--only", "33-flutter-tests", "--shard", of)
      const [first, second] = [share("1/2"), share("2/2")]
      expect({ code: first.code, text: first.text }).toMatchObject({ code: 0 })
      expect(second.code).toBe(1)
      expect(second.text).toContain(
        'flutter/trial/test/trial_test.dart: the test "of a group two is three" fails',
      )
    },
    600_000,
  )

  testWithFlutter(
    "a share that gets no test of a package passes with a note",
    () => {
      const where = place(passing)
      const share = (of: string) => runCheck(where, "--only", "33-flutter-tests", "--shard", of)
      const [first, second] = [share("1/2"), share("2/2")]
      expect({ code: first.code, text: first.text }).toMatchObject({ code: 0 })
      expect(first.text).not.toContain("has no test of")
      expect({ code: second.code, text: second.text }).toMatchObject({ code: 0 })
      expect(second.text).toContain("note  share 2 of 2 has no test of flutter/trial")
    },
    600_000,
  )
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
