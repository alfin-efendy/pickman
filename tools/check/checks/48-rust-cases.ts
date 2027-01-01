// Every case of every contract that is built in egui has passed. The tests of the gallery run the cases
// and write down what became of each; this check reads that and names them. The check of the tests,
// which comes first, has taken away what an earlier run wrote.

import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { isBuilt, type Contract } from "../../contracts/types"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"
export const records = "reads"

type CaseRecord = { name: string; result: "passed" | "failed" | "left out"; reason?: string }

const load = (path: string): unknown => JSON.parse(readFileSync(path, "utf8")) as unknown

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  const contracts = join(input.root, "design", "components")
  const files = existsSync(contracts) ? readdirSync(contracts).sort() : []
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    const contract = load(join(contracts, file)) as Contract
    if (!isBuilt(contract, "egui")) continue
    const written = join(input.root, "build", "cases", "egui", file)
    const ran = existsSync(written) ? (load(written) as { cases: CaseRecord[] }).cases : []
    for (const { it } of contract.cases) {
      const one = ran.find(({ name }) => name === it)
      if (one === undefined || one.result === "failed") {
        const what = one === undefined ? "did not run in egui" : `failed in egui: ${one.reason}`
        failures.push({ place: `design/components/${file}`, reason: `${contract.name} "${it}" ${what}` })
      } else {
        notes.push(`${contract.name}: ${one.result}, ${it}${one.reason ? ` (${one.reason})` : ""}`)
      }
    }
  }
  return { failures, notes }
}
