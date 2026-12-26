// Prettier reads every tracked file it owns. A file it would change is a failure that names it.
// Markdown is not among them: `DESIGN.md` has the lint of @google/design.md, and the prose of the
// repository is read by people.

import { BUN, brokeDownReason, notInstalled, start } from "../tool"
import { inGroups, trackedOfKind } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

/** What Prettier formats here. Everything else is read by another tool, or by nobody. */
export const ENDINGS = [".ts", ".js", ".mjs", ".cjs", ".svelte", ".css", ".json", ".yaml", ".yml", ".html"]

export function run(input: CheckInput): CheckResult {
  const missing = notInstalled(input.root, ["prettier", "prettier-plugin-svelte"])
  if (missing.length > 0) return { failures: missing, notes: [] }

  const files = trackedOfKind(input.root, ENDINGS)
  if (files.length === 0) return { failures: [], notes: ["no file for Prettier to read"] }

  const failures: Failure[] = []
  for (const group of inGroups(files)) {
    const ran = start([BUN, "x", "prettier", "--check", "--no-color", "--log-level", "warn", ...group], {
      cwd: input.root,
    })
    // Prettier ends with 1 when a file differs and with 2 when it could not read one.
    const named = ran.text
      .split("\n")
      .map((line) => line.replace(/^\[warn] /, "").trim())
      .filter((line) => group.includes(line))
    for (const file of named) {
      failures.push({
        place: file,
        reason: "Prettier would change this file. Run `bun x prettier --write .`.",
      })
    }
    if (ran.code !== 0 && named.length === 0) {
      failures.push({ place: "prettier", reason: brokeDownReason("prettier --check", ran) })
    }
  }
  return { failures, notes: [] }
}
