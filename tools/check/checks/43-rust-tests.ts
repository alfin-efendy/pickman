// Every test of the Rust workspace: the units beside the code and the one integration binary of
// each crate. A new test is found by cargo itself.

import { join } from "node:path"

import { brokeDownReason, missingReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

export function run(input: CheckInput): CheckResult {
  const ran = start(["cargo", "test", "--workspace", "--all-targets"], { cwd: join(input.root, "rust") })
  if (ran.missing)
    return { failures: [{ place: "cargo", reason: missingReason("cargo", input.versions.rust) }], notes: [] }
  if (ran.code === 0) return { failures: [], notes: [] }

  const failures: Failure[] = []
  // cargo lists what failed under "failures:", each test once by its path in the crate.
  const listed = /\nfailures:\n((?:\s{4}\S+\n)+)/g
  for (const [, block] of ran.text.matchAll(listed)) {
    for (const name of (block as string).trim().split("\n")) {
      failures.push({ place: "rust", reason: `the test ${name.trim()} fails` })
    }
  }
  const seen = new Set(failures.map((failure) => failure.reason))
  const once = failures.filter((failure) => seen.delete(failure.reason))
  if (once.length === 0) once.push({ place: "cargo test", reason: brokeDownReason("cargo test", ran) })
  return { failures: once, notes: [] }
}
