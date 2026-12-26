// Every test of tools/, of the Svelte package and of the web gallery, with Bun's own runner.
// A new test file is found by the runner itself; no list names it.

import { BUN, brokeDownReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

/** Where the TypeScript of this repository stands. Bun looks for *.test.ts below them. */
export const FOLDERS = ["tools", "web"]

export function run(input: CheckInput): CheckResult {
  const ran = start([BUN, "test", ...FOLDERS], { cwd: input.root })
  if (ran.missing) return { failures: [{ place: "bun", reason: "Bun is not on the PATH" }], notes: [] }

  const failures: Failure[] = []
  let file = "bun test"
  for (const line of ran.text.split("\n").map((entry) => entry.trim())) {
    if (/\.test\.(ts|tsx|js)x?:$/.test(line)) file = line.slice(0, -1).replaceAll("\\", "/")
    const failed = /^\(fail\) (.*?)(?: \[[0-9.]+m?s\])?$/.exec(line)
    if (failed) failures.push({ place: file, reason: `the test "${failed[1]}" fails` })
  }

  if (ran.code === 0) return { failures, notes: [] }
  if (/did not match any test files/.test(ran.text)) {
    // No test file below these folders yet: the tickets that write them are still to come.
    return { failures, notes: [`no test of TypeScript below ${FOLDERS.join(" and ")} yet`] }
  }
  if (failures.length === 0) failures.push({ place: "bun test", reason: brokeDownReason("bun test", ran) })
  return { failures, notes: [] }
}
