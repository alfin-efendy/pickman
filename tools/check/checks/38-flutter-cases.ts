// Every case of every contract that is built in Flutter has passed. The tests of the gallery run the
// cases and write down what became of each; this check reads that and names them. The check of the
// tests, which comes first, has taken away what an earlier run wrote.

import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { isBuilt, type Contract } from "../../contracts/types"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"
export const records = "reads"

/** The folder in which the runner of the cases writes one file for each component. */
const RECORDS = ["build", "cases", "flutter"]

type CaseRecord = { name: string; result: "passed" | "failed" | "left out"; reason?: string }

const load = (path: string): unknown => JSON.parse(readFileSync(path, "utf8")) as unknown

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  const contracts = join(input.root, "design", "components")
  const files = existsSync(contracts) ? readdirSync(contracts).sort() : []
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    const contract = load(join(contracts, file)) as Contract
    if (!isBuilt(contract, "flutter")) continue
    const written = join(input.root, ...RECORDS, file)
    const ran = existsSync(written) ? (load(written) as { cases: CaseRecord[] }).cases : []
    for (const { it } of contract.cases) {
      const one = ran.find(({ name }) => name === it)
      const fail = (what: string) =>
        failures.push({
          place: `design/components/${file}`,
          reason: `${contract.name} "${it}" ${what}`,
        })
      if (one === undefined) fail("did not run in Flutter")
      else if (one.result === "failed") fail(`failed in Flutter: ${one.reason}`)
      else notes.push(`${contract.name}: ${one.result}, ${it}${one.reason ? ` (${one.reason})` : ""}`)
    }
  }
  return { failures, notes }
}
