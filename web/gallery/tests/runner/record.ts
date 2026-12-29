// What became of each case in a run. `bun run check` and the tools read it in
// `build/cases/web/<component>.json`, and in `build/cases/web/svelte-<version>/` for each Svelte alone.

import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import type { Case } from "../../../../tools/contracts/types"

export type CaseRecord = { name: string; result: "passed" | "failed" | "left out"; reason?: string }

/** The faults of each case that ran with one Svelte, by the name of the case. */
export type Run = { svelte: string; faults: ReadonlyMap<string, string[]> }

const RECORDS = join(import.meta.dirname, "..", "..", "..", "..", "build", "cases", "web")

/** A case has passed when it ran and passed in every run. */
export function recordOf(cases: Case[], runs: Run[]): CaseRecord[] {
  return cases.map(({ it: name, only }) => {
    if (only && !only.includes("web"))
      return { name, result: "left out", reason: `only on ${only.join(" and ")}` }
    const said = runs.map(({ svelte, faults }) => ({
      svelte,
      reason: faults.get(name)?.join("; ") ?? "it did not run",
    }))
    const failed = said.filter(({ reason }) => reason !== "")
    if (failed.length === 0) return { name, result: "passed" }
    const isSame = said.every(({ reason }) => reason === said[0]!.reason)
    const reason = isSame
      ? said[0]!.reason
      : failed.map(({ svelte, reason }) => `with Svelte ${svelte}: ${reason}`).join("; ")
    return { name, result: "failed", reason }
  })
}

const pathOf = (file: string, svelte?: string) =>
  join(...(svelte === undefined ? [] : [`svelte-${svelte}`]), `${file}.json`)

/** Takes away what an earlier run wrote, so that it never stands for one that has not come to its end. */
export function clearRecord(file: string, sveltes: string[], folder = RECORDS): void {
  for (const path of [pathOf(file), ...sveltes.map((svelte) => pathOf(file, svelte))])
    rmSync(join(folder, path), { force: true })
}

export function writeRecord(file: string, cases: Case[], runs: Run[], folder = RECORDS): void {
  const write = (path: string, runs: Run[]) => {
    const record = { component: file, platform: "web", cases: recordOf(cases, runs) }
    mkdirSync(dirname(join(folder, path)), { recursive: true })
    writeFileSync(join(folder, path), `${JSON.stringify(record, undefined, 2)}\n`)
  }
  for (const run of runs) write(pathOf(file, run.svelte), [run])
  write(pathOf(file), runs)
}
