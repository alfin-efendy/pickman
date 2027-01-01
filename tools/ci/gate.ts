#!/usr/bin/env bun
// bun tools/ci/gate.ts --plan <json> --results <json>: whether a run passed. The plan is what plan.ts
// printed, and the results are those that GitHub gives a job about the jobs it needs: `toJSON(needs)`. It
// prints the verdict as JSON and ends with 0 or 1. Whatever it cannot read does not pass.

import { parseArgs } from "node:util"

export type Verdict = { passed: boolean; faults: string[] }

type Entry = { run?: unknown; result?: unknown } | undefined

const entriesOf = (value: unknown): Record<string, Entry> =>
  typeof value === "object" && value !== null ? (value as Record<string, Entry>) : {}

/** Why one job keeps the gate shut. `run` is what Plan said of it, and nothing when it said nothing. */
function faultOf(run: unknown, result: unknown): string | undefined {
  if (result === "success") return undefined
  // Plan said that it need not run, so it may be skipped or absent.
  if (run === false && (result === "skipped" || result === undefined)) return undefined
  if (result === undefined) return "has no result, although Plan selected it."
  if (result !== "skipped") return `ended with ${String(result)}.`
  return run === true
    ? "was skipped, although Plan selected it."
    : "was skipped, and Plan did not say that it need not run."
}

export function gate(plan: unknown, results: unknown): Verdict {
  const planned = entriesOf(entriesOf(plan)["jobs"])
  const told = entriesOf(results)
  const faults: string[] = []
  if (Object.keys(planned).length === 0) faults.push("There is no plan with jobs.")
  if (Object.keys(told).length === 0) faults.push("There are no results of the jobs.")
  for (const name of new Set([...Object.keys(planned), ...Object.keys(told)])) {
    const fault = faultOf(planned[name]?.run, told[name]?.result)
    if (fault !== undefined) faults.push(`${name} ${fault}`)
  }
  return { passed: faults.length === 0, faults }
}

function parsed(text: string | undefined): unknown {
  try {
    return JSON.parse(text ?? "") as unknown
  } catch {
    return undefined
  }
}

if (import.meta.main) {
  const options = { plan: { type: "string" }, results: { type: "string" } } as const
  const { values } = parseArgs({ args: process.argv.slice(2), options })
  const verdict = gate(parsed(values.plan), parsed(values.results))
  console.log(JSON.stringify(verdict))
  process.exit(verdict.passed ? 0 : 1)
}
