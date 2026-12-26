// Bun runs every script and every check of this repository, so its version is checked first.
// The Bun that runs this file is the one that matters: a second Bun on the PATH would not be used.

import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "design"

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  if (Bun.version !== input.versions.bun) {
    failures.push({
      place: "versions.json",
      reason: `Bun ${Bun.version} runs this check, and versions.json asks for Bun ${input.versions.bun}`,
    })
  }
  return { failures, notes: [] }
}
