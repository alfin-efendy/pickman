// Every example of the egui gallery comes to rest and holds at a zoom factor of 2, and what opens in one
// leaves nothing behind. The sweeps are tests of the gallery and write down what they found; this check
// names the page and the example. The check of the tests, which comes first, has taken away what an earlier
// run wrote.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"
export const records = "reads"

/** The sweeps by the names of their files, and what an example does when it is right. */
const SWEEPS = {
  rest: "come to rest",
  size: "hold at a zoom factor of 2",
  leaks: "close 200 times without leaving anything behind",
}

type Swept = {
  /** How many were looked at. */
  examples: number
  leftOut: number
  failures: { page: string; example: string; fault: string }[]
}

export function run({ root }: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  if (!existsSync(join(root, "rust", "gallery", "src", "pages"))) return { failures, notes }
  for (const [name, right] of Object.entries(SWEEPS)) {
    const place = `build/sweeps/egui/${name}.json`
    const file = join(root, place)
    const swept = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Swept) : undefined
    if (swept === undefined || swept.examples === 0) {
      failures.push({ place, reason: "the sweep of egui did not run over any example" })
      continue
    }
    for (const { page, example, fault } of swept.failures) {
      const written = `design/gallery/${page}.json`
      const place = existsSync(join(root, written)) ? written : `rust/gallery/src/pages/${page}.rs`
      failures.push({ place, reason: `in egui, the example ${example} does not ${right}: ${fault}` })
    }
    if (swept.failures.length > 0) continue
    const left = swept.leftOut > 0 ? `, and ${swept.leftOut} are left out because they move for ever` : ""
    notes.push(`${swept.examples} examples of the egui gallery ${right}${left}`)
  }
  return { failures, notes }
}
