// cargo and rustc are the Rust of versions.json, both of them: the pictures and the generated
// Rust depend on the version, so another one is a failure rather than a note.

import { brokeDownReason, found, missingReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const wanted = input.versions.rust
  for (const tool of ["cargo", "rustc"]) {
    const ran = start([tool, "--version"], { cwd: input.root })
    if (ran.missing) {
      failures.push({ place: tool, reason: missingReason(tool, wanted) })
      continue
    }
    if (ran.code !== 0) {
      failures.push({ place: tool, reason: brokeDownReason(`${tool} --version`, ran) })
      continue
    }
    const version = found(ran, new RegExp(`${tool} ([0-9]+\\.[0-9]+\\.[0-9]+)`))
    if (version === undefined) {
      failures.push({ place: tool, reason: `${tool} --version says no version: ${ran.text.trim()}` })
      continue
    }
    if (version !== wanted) {
      failures.push({
        place: tool,
        reason: `${tool} ${version} stands on the PATH, and versions.json asks for ${wanted}`,
      })
    }
  }
  return { failures, notes: [] }
}
