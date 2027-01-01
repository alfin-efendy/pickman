// The browser tests of web/gallery, in Playwright, with Bun as the runtime.
// `bun run playwright test` is the way that works here: `bunx --bun playwright test` starts no
// worker (research/bun-without-node.md). A new test file is found by Playwright itself.
//
// The folder web/gallery/tests is Playwright's alone: bunfig.toml keeps Bun's own runner out of it,
// and playwright.config.ts collects every name in it that Bun would take for a test elsewhere.

import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { placeIn, placesIn } from "../place"
import { BUN, brokeDownReason, missingReason, notInstalled, start } from "../tool"
import type { CheckInput, CheckResult, Failure, Share } from "../types"

export const part = "web"
export const splits = true
export const records = "writes"

/** Where the browser tests of the gallery stand, and where Playwright is told to look. */
export const GALLERY = "web/gallery"

/** Whether a folder holds a file, in itself or below. */
const holdsFiles = (folder: string): boolean =>
  existsSync(folder) &&
  readdirSync(folder, { recursive: true, withFileTypes: true }).some((entry) => entry.isFile())

/** What Playwright says is wrong. What was thrown and is no Error has a `value`. */
type Wrong = {
  message?: string
  value?: string
  location?: { file: string; line: number; column: number }
}

type Suite = {
  /** The name of a group of tests, or of the file for the suite around them all. */
  title: string
  specs: {
    title: string
    file: string
    line: number
    column: number
    /** The test in each browser. */
    tests: {
      projectName: string
      status: string
      expectedStatus: string
      /** `error` is the first of `errors`, whose messages have the code and the stack behind them. */
      results: { status?: string; error?: Wrong; errors: Wrong[] }[]
    }[]
  }[]
  suites?: Suite[]
}

/** What the check reads of the report that Playwright writes with `json`. */
export type Report = { config: { rootDir: string }; suites: Suite[]; errors: Wrong[] }

/** As much of one error as one can take in at a glance. */
const MOST_LETTERS = 400

/** Without colours and whatever else moves a terminal. */
const plain = (text = "") => Bun.stripANSI(text).replaceAll(/[^\P{Cc}\n\t]/gu, "")

/** What an error says, on one line. A log holds the headers of a request, so nothing of it is said. */
function messageOf(error: Wrong | undefined, root: string): string {
  const text = plain(error?.message ?? error?.value).split(/^\s*(?:Call|Browser) logs?:/im)[0]!
  const lines = placesIn(root, text).split("\n")
  const inOne = (some: string[]) =>
    some
      .map((line) => line.trim().replaceAll(/\s+/g, " "))
      .filter((line) => line !== "")
      .join(" / ")
  const whole = inOne(lines)
  if (whole.length <= MOST_LETTERS) return whole
  // Of a difference, what changed is said, and not the lines that stand around it.
  const from = lines.findIndex((line) => line.startsWith("- Expected"))
  const short = inOne(from < 0 ? lines : lines.filter((line, at) => at < from || /^[-+]/.test(line)))
  return short.length <= MOST_LETTERS ? short : `${short.slice(0, MOST_LETTERS).trimEnd()}…`
}

/** The report has the second error of a test only with its code and its stack. Both are cut off. */
const withoutCode = (error: Wrong | undefined): Wrong => ({
  message: plain(error?.message).split(/^[ >]*\d+ \||^ +at .+:\d+:\d+\)?$/m)[0]!,
})

/** Each test that failed, once for each browser, and each error outside of every test. */
export function fromReport({ config, suites, errors }: Report, root: string): Failure[] {
  const failures: Failure[] = []
  const walk = ({ specs, suites }: Suite, around: string[]) => {
    for (const { title, file, line, column, tests } of specs) {
      for (const { projectName, status, expectedStatus, results } of tests) {
        if (status !== "unexpected") continue
        const result = results.find(({ errors }) => errors.length > 0)
        const said = [messageOf(result?.error, root), messageOf(withoutCode(result?.errors[1]), root)]
        const ended = results.at(-1)?.status
        if (!result && ended) said.push(`it is meant to be ${expectedStatus}, and is ${ended}`)
        const why = said.filter((one) => one !== "").join(" / ")
        const name = [...around, title].filter((one) => one !== "").join(" › ")
        failures.push({
          place: `${placeIn(root, `${config.rootDir}/${file}`)}:${line}:${column}`,
          reason: `the browser test "${name}" fails${projectName && ` in ${projectName}`}${why && `: ${why}`}`,
        })
      }
    }
    for (const suite of suites ?? []) walk(suite, [...around, suite.title])
  }
  for (const suite of suites) walk(suite, [])
  for (const error of errors) {
    const { file = "", line, column } = error.location ?? {}
    const place = placeIn(root, file)
    failures.push({
      place: place.startsWith(`${GALLERY}/`) ? `${place}:${line}:${column}` : GALLERY,
      reason: `outside every test: ${messageOf(error, root)}`,
    })
  }
  return failures
}

/** What the report in this file says, or nothing when Playwright broke down before it wrote one. */
function failuresIn(file: string, root: string): Failure[] {
  try {
    return fromReport(JSON.parse(readFileSync(file, "utf8")) as Report, root)
  } catch {
    return []
  }
}

/** How Playwright is started, for the whole run or for one share of it. */
export function playwright(share?: Share): string[] {
  const only = share === undefined ? [] : [`--shard=${share.index}/${share.count}`]
  return [BUN, "run", "playwright", "test", ...only]
}

/** Whether the report of a run names no test, as that of a share beyond the last test does. */
function holdsNoTest(file: string): boolean {
  const isEmpty = ({ specs, suites }: Suite): boolean => specs.length === 0 && (suites ?? []).every(isEmpty)
  return (JSON.parse(readFileSync(file, "utf8")) as Report).suites.every(isEmpty)
}

export function run(input: CheckInput): CheckResult {
  // The browser tests write down what became of each case. What an earlier run wrote must not stand for
  // one that did not run now.
  rmSync(join(input.root, "build", "cases", "web"), { recursive: true, force: true })
  const missing = notInstalled(input.root, ["@playwright/test"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  const where = join(input.root, ...GALLERY.split("/"))
  if (!holdsFiles(join(where, "tests"))) {
    // So it is only in a copy that a test makes of the repository.
    return { failures: [], notes: [`${GALLERY} has no browser test yet`] }
  }
  if (!existsSync(join(where, "playwright.config.ts"))) {
    const reason = "this file is missing, so no runner starts the browser tests beside it"
    return { failures: [{ place: `${GALLERY}/playwright.config.ts`, reason }], notes: [] }
  }

  // Beside the lines for a person, a report whose fields the check reads. It has a folder of its own, because
  // another check may run in this checkout, and goes with it, because it holds the headers of requests.
  const folder = mkdtempSync(join(tmpdir(), "pickman-browser-tests-"))
  try {
    const report = join(folder, "report.json")
    const ran = start([...playwright(input.share), "--add-reporter=json"], {
      cwd: where,
      env: { ...(process.env as Record<string, string>), PLAYWRIGHT_JSON_OUTPUT_FILE: report },
    })
    if (ran.missing) {
      return {
        failures: [{ place: "playwright", reason: missingReason("Playwright", input.versions.playwright) }],
        notes: [],
      }
    }
    if (ran.code === 0) {
      const { share } = input
      const isIdle = share !== undefined && holdsNoTest(report)
      const note = isIdle ? [`share ${share.index} of ${share.count} has no browser test`] : []
      return { failures: [], notes: note }
    }
    const failures = failuresIn(report, input.root)
    if (failures.length === 0)
      failures.push({ place: GALLERY, reason: brokeDownReason("playwright test", ran) })
    return { failures, notes: [] }
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
}
