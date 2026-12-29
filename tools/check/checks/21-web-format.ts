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
    // Prettier writes "[warn] <path>" for a file it would change, and for one it cannot read
    // "[error] <path>: <what is wrong> (line:column)", with the lines around that place below it.
    let changed = 0
    let unreadable = 0
    for (const line of ran.text.split("\n").map((entry) => entry.trim())) {
      const would = group.find((file) => line === `[warn] ${file}`)
      const broken = group.find((file) => line.startsWith(`[error] ${file}: `))
      if (would !== undefined) {
        changed += 1
        // The file is named rather than the folder, which may hold generated files as well.
        failures.push({
          place: would,
          reason: `Prettier would change this file. Run \`bun x prettier --write ${would}\`.`,
        })
      } else if (broken !== undefined) {
        unreadable += 1
        const what = line.slice(`[error] ${broken}: `.length)
        const at = /^(.*) \((\d+:\d+)\)$/.exec(what)
        failures.push({
          place: at ? `${broken}:${at[2]}` : broken,
          reason: `Prettier cannot read this file: ${at ? at[1] : what}`,
        })
      }
    }
    // It ends with 1 when a file would change, and with 2 when something went wrong.
    if (ran.code !== 0 && unreadable === 0 && (changed === 0 || ran.code !== 1)) {
      failures.push({ place: "prettier", reason: brokeDownReason("prettier --check", ran) })
    }
  }
  return { failures, notes: [] }
}
