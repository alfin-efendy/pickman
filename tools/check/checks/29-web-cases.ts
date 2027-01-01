// Every case of every contract that is built for the web has passed, with the oldest and with the newest
// Svelte of versions.json. The browser tests run the cases and write down what became of each; this check
// reads that and names them. The check of the browser tests, which comes first, has taken away what an
// earlier run wrote.

import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { isBuilt, type Contract } from "../../contracts/types"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"
export const records = "reads"

type CaseRecord = { name: string; result: "passed" | "failed" | "left out"; reason?: string }

const load = (path: string): unknown => JSON.parse(readFileSync(path, "utf8")) as unknown

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  const { oldest, newest } = input.versions.svelte
  const sveltes = [...new Set([oldest, newest])]
  const contracts = join(input.root, "design", "components")
  const files = existsSync(contracts) ? readdirSync(contracts).sort() : []
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    const contract = load(join(contracts, file)) as Contract
    if (!isBuilt(contract, "web")) continue
    const ran = sveltes.map((svelte) => {
      const written = join(input.root, "build", "cases", "web", `svelte-${svelte}`, file)
      return existsSync(written) ? (load(written) as { cases: CaseRecord[] }).cases : []
    })
    for (const { it } of contract.cases) {
      const said = `${contract.name} "${it}"`
      const found = ran.map((cases) => cases.find(({ name }) => name === it))
      const faults = found.flatMap((one, index) => {
        const where = `on the web with Svelte ${sveltes[index]}`
        if (one === undefined) return [`${said} did not run ${where}`]
        return one.result === "failed" ? [`${said} failed ${where}: ${one.reason}`] : []
      })
      failures.push(...faults.map((reason) => ({ place: `design/components/${file}`, reason })))
      if (faults.length > 0) continue
      const { result, reason } = found[0]!
      notes.push(`${contract.name}: ${result}, ${it} (${reason ?? `Svelte ${sveltes.join(" and ")}`})`)
    }
  }
  return { failures, notes }
}
