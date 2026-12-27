// The browser tests of web/gallery, in Playwright, with Bun as the runtime.
// `bun run playwright test` is the way that works here: `bunx --bun playwright test` starts no
// worker (research/bun-without-node.md). A new test file is found by Playwright itself.
//
// The folder web/gallery/tests is Playwright's alone: bunfig.toml keeps Bun's own runner out of it,
// and playwright.config.ts collects every name in it that Bun would take for a test elsewhere.

import { existsSync, readdirSync, rmSync } from "node:fs"
import { join } from "node:path"

import { placeIn } from "../place"
import { BUN, brokeDownReason, missingReason, notInstalled, start } from "../tool"
import type { Ran } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

/** Where the browser tests of the gallery stand, and where Playwright is told to look. */
export const GALLERY = "web/gallery"

/** Whether a folder holds a file, in itself or below. */
const holdsFiles = (folder: string): boolean =>
  existsSync(folder) &&
  readdirSync(folder, { recursive: true, withFileTypes: true }).some((entry) => entry.isFile())

/**
 * The line reporter writes "  1) [chromium] › tests/a.spec.ts:3:1 › the name of the test ────" for
 * each failure, with the path as the system writes it, and what went wrong outside every test
 * without a number of its own.
 */
export function fromPlaywright(ran: Ran): Failure[] {
  const failures: Failure[] = []
  for (const line of ran.text.split("\n")) {
    const said = /^\d+\) (?:\[([^\]]+)\] › )?(.+?):(\d+):(\d+) › (.+?)(?: ─+)?$/.exec(line.trim())
    if (!said) continue
    failures.push({
      place: `${placeIn("", said[2] as string, GALLERY)}:${said[3]}:${said[4]}`,
      reason: `the browser test "${said[5]}" fails${said[1] === undefined ? "" : ` in ${said[1]}`}`,
    })
  }
  if (failures.length === 0 || /not a part of any test/.test(ran.text))
    failures.push({ place: GALLERY, reason: brokeDownReason("playwright test", ran) })
  return failures
}

export function run(input: CheckInput): CheckResult {
  // The browser tests write down what became of each case. What an earlier run wrote must not stand for
  // one that did not run now.
  rmSync(join(input.root, "build", "cases", "web"), { recursive: true, force: true })
  const missing = notInstalled(input.root, ["@playwright/test"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  const where = join(input.root, ...GALLERY.split("/"))
  if (!holdsFiles(join(where, "tests"))) {
    // Git records no empty folder, so a fresh clone has no tests/ until the first test lands.
    return { failures: [], notes: [`${GALLERY} has no browser test yet; tickets 09, 16 and 19 write them`] }
  }
  if (!existsSync(join(where, "playwright.config.ts"))) {
    const reason = "this file is missing, so no runner starts the browser tests beside it"
    return { failures: [{ place: `${GALLERY}/playwright.config.ts`, reason }], notes: [] }
  }

  const ran = start([BUN, "run", "playwright", "test"], { cwd: where })
  if (ran.missing) {
    return {
      failures: [{ place: "playwright", reason: missingReason("Playwright", input.versions.playwright) }],
      notes: [],
    }
  }
  return { failures: ran.code === 0 ? [] : fromPlaywright(ran), notes: [] }
}
