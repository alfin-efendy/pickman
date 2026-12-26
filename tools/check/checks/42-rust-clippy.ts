// cargo clippy over the whole workspace, every target, with the lints of rust/Cargo.toml.
// A warning of clippy is a failure here: the kit denies unwrap and expect outside tests, and
// forbids unsafe code, so nothing it says may pass unseen.

import { join } from "node:path"

import { brokeDownReason, missingReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

export function run(input: CheckInput): CheckResult {
  const ran = start(["cargo", "clippy", "--workspace", "--all-targets", "--message-format", "short"], {
    cwd: join(input.root, "rust"),
  })
  if (ran.missing)
    return { failures: [{ place: "cargo", reason: missingReason("cargo", input.versions.rust) }], notes: [] }
  if (ran.code === 0) return { failures: [], notes: [] }

  // The short format writes one line per finding: path:line:column: error|warning: what it is.
  const failures: Failure[] = []
  for (const line of ran.text.split("\n")) {
    const said = /^(.+?\.rs):(\d+):(\d+): (error|warning)(\[[^\]]+])?: (.*)$/.exec(line.trim())
    if (!said) continue
    failures.push({
      place: `rust/${(said[1] as string).replaceAll("\\", "/")}:${said[2]}:${said[3]}`,
      reason: `${said[4]}: ${said[6]}`,
    })
  }
  if (failures.length === 0)
    failures.push({ place: "cargo clippy", reason: brokeDownReason("cargo clippy", ran) })
  return { failures, notes: [] }
}
