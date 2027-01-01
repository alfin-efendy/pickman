// Every test of every package below flutter/. A package without a test folder is a note.
// A share of the check is a share of the tests of each file, as Flutter deals them out.

import { existsSync, rmSync } from "node:fs"
import { join } from "node:path"

import { flutterPackages } from "../packages"
import { placeIn } from "../place"
import { brokeDownReason, missingReason, start } from "../tool"
import type { Ran } from "../tool"
import type { CheckInput, CheckResult, Failure, Share } from "../types"

export const part = "flutter"
export const splits = true
export const records = "writes"

type Event = {
  type?: string
  suite?: { id?: number; path?: string }
  test?: { id?: number; name?: string; suiteID?: number }
  testID?: number
  result?: string
  hidden?: boolean
}

/** What the reporter of Dart says, one JSON object per line, with the carriage returns taken out. */
function events(text: string): Event[] {
  return text
    .replaceAll("\r", "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{") && line.endsWith("}"))
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Event]
      } catch {
        return []
      }
    })
}

/**
 * Each test that failed, at the file it was started from. That file is the path of its suite, on
 * every system: the `url` of a test is where test() or testWidgets() was called, which for a widget
 * test lies inside flutter_test.
 */
export function fromFlutterTest(ran: Ran, root: string, unit: string): Failure[] {
  const said = events(ran.text)
  const failures = failedTests(said, root, unit)
  // The last event says that the run came to its end. Without it, there may be more to tell.
  if (failures.length === 0 || !said.some((event) => event.type === "done")) {
    failures.push({ place: unit, reason: brokeDownReason(`flutter test in ${unit}`, ran) })
  }
  return failures
}

/** The failure of one test of the file at `path`, which is undefined when no event named it. */
function failureOf(name: string | undefined, path: string | undefined, root: string, unit: string): Failure {
  return {
    place: path === undefined ? unit : placeIn(root, path, unit),
    // A file that does not compile fails as a test of this name, before any of its own.
    reason:
      path !== undefined && name === `loading ${path}`
        ? "this test file cannot be loaded"
        : `the test "${name ?? "of no name"}" fails`,
  }
}

/** The failures that the events of a run name, one for each test that failed. */
function failedTests(said: Event[], root: string, unit: string): Failure[] {
  const failures: Failure[] = []
  const suites = new Map<number, string>()
  const tests = new Map<number, Event["test"]>()
  for (const event of said) {
    if (event.suite?.id !== undefined && event.suite.path) suites.set(event.suite.id, event.suite.path)
    if (event.type === "testStart" && event.test?.id !== undefined) tests.set(event.test.id, event.test)
    if (event.type !== "testDone" || event.hidden === true) continue
    if (event.result !== "failure" && event.result !== "error") continue
    const test = tests.get(event.testID ?? -1)
    const path = suites.get(test?.suiteID ?? -1)
    failures.push(failureOf(test?.name, path, root, unit))
  }
  return failures
}

/** How `flutter test` is started, for the whole run or for one share of it. */
export function flutterTest(share?: Share): string[] {
  // Flutter counts its shares from 0.
  const only =
    share === undefined ? [] : [`--total-shards=${share.count}`, `--shard-index=${share.index - 1}`]
  return ["flutter", "test", "--reporter", "json", ...only]
}

/** With which `flutter test` ends when it found no test to run. */
const NO_TEST = 79

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  // The tests of the gallery write down what became of each case. What an earlier run wrote must not
  // stand for one that did not run now.
  rmSync(join(input.root, "build", "cases", "flutter"), { recursive: true, force: true })
  for (const unit of flutterPackages(input.root)) {
    const where = join(input.root, ...unit.split("/"))
    if (!existsSync(join(where, "test"))) {
      notes.push(`${unit} has no test folder yet`)
      continue
    }
    const ran = start(flutterTest(input.share), { cwd: where })
    if (ran.missing) {
      return {
        failures: [{ place: "flutter", reason: missingReason("Flutter", input.versions.flutter) }],
        notes: [],
      }
    }
    const { share } = input
    // Of more shares than a file has tests, some are left without one.
    if (share !== undefined && ran.code === NO_TEST) {
      notes.push(`share ${share.index} of ${share.count} has no test of ${unit}`)
    } else if (ran.code !== 0) failures.push(...fromFlutterTest(ran, input.root, unit))
  }
  return { failures, notes }
}
