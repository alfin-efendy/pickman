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
 * What Playwright says below the name of a failed test, up to the code, the stack or the next failure,
 * and no more of it than one can take in at a glance.
 */
function reasonBelow(lines: string[]): string {
  const end = lines.findIndex((line) => /^(> )?\d+( |\))|^at |^Error Context:/.test(line))
  const said = lines.slice(0, end < 0 ? undefined : end).filter((line) => line !== "")
  return said.slice(0, 8).join(" / ").slice(0, 400)
}

/**
 * The line reporter writes "  1) [chromium] › tests/a.spec.ts:3:1 › the name of the test ────" for
 * each failure, with the path as the system writes it, and what went wrong outside every test
 * without a number of its own.
 */
export function fromPlaywright(ran: Ran): Failure[] {
  const failures: Failure[] = []
  const lines = ran.text.split("\n").map((line) => line.trim())
  for (const [at, line] of lines.entries()) {
    const said = /^\d+\) (?:\[([^\]]+)\] › )?(.+?):(\d+):(\d+) › (.+?)(?: ─+)?$/.exec(line)
    if (!said) continue
    const why = reasonBelow(lines.slice(at + 1))
    failures.push({
      place: `${placeIn("", said[2] as string, GALLERY)}:${said[3]}:${said[4]}`,
      reason: `the browser test "${said[5]}" fails${said[1] === undefined ? "" : ` in ${said[1]}`}${why === "" ? "" : `: ${why}`}`,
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
    // So it is only in a copy that a test makes of the repository.
    return { failures: [], notes: [`${GALLERY} has no browser test yet`] }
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
