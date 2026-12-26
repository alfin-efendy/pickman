// The browser tests of web/gallery, in Playwright, with Bun as the runtime.
// `bun run playwright test` is the way that works here: `bunx --bun playwright test` starts no
// worker (research/bun-without-node.md). A new test file is found by Playwright itself.

import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { BUN, brokeDownReason, missingReason, notInstalled, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

/** Where the browser tests of the gallery stand, and where Playwright is told to look. */
export const GALLERY = "web/gallery"

const specs = (where: string): string[] => {
  const folder = join(where, "tests")
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((name) =>
    /\.spec\.[tj]s$/.test(name),
  )
}

export function run(input: CheckInput): CheckResult {
  const missing = notInstalled(input.root, ["@playwright/test"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  const where = join(input.root, ...GALLERY.split("/"))
  if (!existsSync(join(where, "playwright.config.ts"))) {
    return { failures: [], notes: [`${GALLERY} has no Playwright settings yet`] }
  }
  if (specs(where).length === 0) {
    // Git records no empty folder, so a fresh clone has no tests/ until the first test lands.
    return { failures: [], notes: [`${GALLERY} has no browser test yet; tickets 09, 16 and 19 write them`] }
  }

  const ran = start([BUN, "run", "playwright", "test"], { cwd: where })
  if (ran.missing) {
    return {
      failures: [{ place: "playwright", reason: missingReason("Playwright", input.versions.playwright) }],
      notes: [],
    }
  }
  if (ran.code === 0) return { failures: [], notes: [] }

  // The line reporter writes "  1) tests/a.spec.ts:3:1 › the name of the test ..." per failure.
  const failures: Failure[] = []
  for (const line of ran.text.split("\n")) {
    const said = /^\d+\)\s+(\S+?):(\d+):(\d+) › (.+?)(?:\s+─+)?$/.exec(line.trim())
    if (!said) continue
    failures.push({
      place: `${GALLERY}/${(said[1] as string).replaceAll("\\", "/")}:${said[2]}:${said[3]}`,
      reason: `the browser test "${said[4]}" fails`,
    })
  }
  if (failures.length === 0)
    failures.push({ place: GALLERY, reason: brokeDownReason("playwright test", ran) })
  return { failures, notes: [] }
}
