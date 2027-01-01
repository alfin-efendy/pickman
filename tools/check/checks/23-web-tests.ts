// Every test of tools/, of the Svelte package and of the web gallery, with Bun's own runner.
// A new test file is found by the runner itself; no list names it. The browser tests below
// web/gallery/tests are not among them: bunfig.toml leaves that folder to Playwright.
// A share of the check is a share of the test files, as Bun deals them out.

import { BUN, brokeDownReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure, Share } from "../types"

export const part = "web"
export const splits = true

/** Where the TypeScript of this repository stands. Bun looks for its tests below them. */
export const FOLDERS = ["tools", "web"]

/** As much of a message as one can take in at a glance. */
const MOST_LINES = 8
const MOST_LETTERS = 400

/**
 * The first lines of what Bun says of a failed test, whose line `(fail)` stands at `end`. They stand
 * above it, behind the lines of the test and a caret, and end where the stack begins. That a test ran
 * out of time stands below it.
 */
function messageOf(lines: string[], end: number): string {
  let start = end
  while (start > 0 && !/^\((pass|fail|skip|todo)\) /.test(lines[start - 1]!)) start -= 1
  const above = lines.slice(start, end)
  const isError = (line: string) => /^\w*error: /i.test(line)
  // What a test logs may look alike, and has no caret above it.
  const first = above.findIndex((line, at) => isError(line) && above[at - 1]?.trim() === "^")
  const from = first >= 0 ? first : above.findLastIndex(isError)
  const message = from < 0 ? [] : above.slice(from)
  const stack = message.findIndex((line) => /^\s+at /.test(line))
  const said = (stack < 0 ? message : message.slice(0, stack))
    .map((line) => line.trim().replaceAll(/\s+/g, " "))
    .filter((line) => line !== "")
    .slice(0, MOST_LINES)
    .join(" / ")
    .replace(/^error: /, "")
  const late = /^\s+\^ (this test timed out.*?)\.?$/.exec(lines[end + 1] ?? "")?.[1]
  const whole = [said, late].filter(Boolean).join(" / ")
  return whole.length > MOST_LETTERS ? `${whole.slice(0, MOST_LETTERS).trimEnd()}…` : whole
}

/** How `bun test` is started, for the whole run or for one share of it. */
export function bunTest(share?: Share): string[] {
  const only = share === undefined ? [] : [`--shard=${share.index}/${share.count}`]
  return [BUN, "test", ...FOLDERS, ...only]
}

export function run(input: CheckInput): CheckResult {
  const { share } = input
  const ran = start(bunTest(share), { cwd: input.root })
  if (ran.missing) return { failures: [{ place: "bun", reason: "Bun is not on the PATH" }], notes: [] }

  // Bun writes the name of a file with a colon behind it, and below it what fails in that file.
  const failures: Failure[] = []
  let file = "bun test"
  let unread = false
  const lines = ran.text.split("\n").map((entry) => entry.trimEnd())
  for (const [at, written] of lines.entries()) {
    const line = written.trim()
    // Behind many tests, Bun lists again what failed, without the names of the files.
    if (/^\d+ tests failed:$/.test(line)) break
    if (/^\S.*[._](test|spec)\.[cm]?[jt]sx?:$/i.test(line)) file = line.slice(0, -1).replaceAll("\\", "/")
    const failed = /^\(fail\) (.*?)(?: \[[0-9.]+m?s\])?$/.exec(line)
    if (failed) {
      const message = messageOf(lines, at)
      const why = message === "" ? "" : `: ${message}`
      failures.push({ place: file, reason: `the test "${failed[1]}" fails${why}` })
    }
    // A file that cannot be read holds no test that could fail: Bun says what is wrong with it below.
    if (/^# Unhandled error/.test(line)) unread = true
    const error = /^\w*error: (.+)$/i.exec(line)
    if (unread && error) {
      failures.push({ place: file, reason: `this test file cannot be read: ${error[1]}` })
      unread = false
    }
  }

  if (ran.code === 0) {
    // Of more shares than there are test files, some are left without one, and Bun says so.
    const isIdle = share !== undefined && /: running 0\/\d+ test files?/.test(ran.text)
    const note = isIdle ? [`share ${share.index} of ${share.count} has no test of TypeScript`] : []
    return { failures, notes: note }
  }
  if (/did not match any test files/.test(ran.text)) {
    // No test file below these folders yet: the tickets that write them are still to come.
    return { failures, notes: [`no test of TypeScript below ${FOLDERS.join(" and ")} yet`] }
  }
  if (failures.length === 0) failures.push({ place: "bun test", reason: brokeDownReason("bun test", ran) })
  return { failures, notes: [] }
}
