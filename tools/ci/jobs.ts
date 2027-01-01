// jobs.json: the job of each check, by its name or its part, and into how many shares a job is split while
// the repository is private and once it is public. A job without `shares` has one. A check that no job takes
// runs in the job rest. The checks that read records stand in no job: they belong to the join of the gate.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { modulesOf } from "../check/run"
import { isPart, type Check, type Part } from "../check/types"

export type Job = { parts?: Part[]; checks?: string[]; shares?: { private: number; public: number } }
export type Jobs = Record<string, Job>

/** What the decisions know of one check. Its name is that of its file without `.ts`. */
export type Known = Pick<Check, "part" | "splits" | "records"> & { name: string }

/** The job of the checks that no job takes. */
export const REST = "rest"

export const readJobs = (file = join(import.meta.dir, "jobs.json")): Jobs =>
  JSON.parse(readFileSync(file, "utf8")) as Jobs

/** The checks of this checkout, as `bun run check` finds them. */
export async function readChecks(): Promise<Known[]> {
  const modules = await modulesOf(join(import.meta.dir, "..", "check", "checks"))
  return modules.map(({ file, module: { part, splits, records } }) => ({
    name: file.replace(/\.ts$/, ""),
    part,
    splits,
    records,
  }))
}

/** The checks that a job takes, by name or by part. */
export const checksOf = (job: Job, checks: Known[]): Known[] =>
  checks.filter(
    (check) =>
      check.records !== "reads" &&
      (job.checks?.includes(check.name) === true || job.parts?.includes(check.part) === true),
  )

function nameFault(name: string, checks: Known[]): string | undefined {
  const check = checks.find((known) => known.name === name)
  if (check === undefined) return `names ${name}, which is no check.`
  if (check.records === "reads") return `names ${name}, which reads records and belongs to the join.`
  return undefined
}

/** What is wrong with the shares of a job, which has the checks it takes. */
function sharesFault({ shares }: Job, taken: Known[]): string | undefined {
  if (shares === undefined) return undefined
  const counts = [shares.private, shares.public]
  if (!counts.every((count) => Number.isInteger(count) && count > 0))
    return "has a number of shares that is not a whole number above 0."
  if (counts.some((count) => count > 1) && !taken.some((check) => check.splits))
    return "has more than one share, and none of its checks can be split."
  return undefined
}

function jobFaults(name: string, job: Job, checks: Known[]): string[] {
  if (name === REST) return [`${REST} is the job of the checks that no job names, and cannot be set.`]
  const faults = [
    ...(job.parts ?? [])
      .filter((part) => !isPart(part))
      .map((part) => `names the part ${part}, which is none.`),
    ...(job.checks ?? []).map((check) => nameFault(check, checks)),
    sharesFault(job, checksOf(job, checks)),
  ]
  return faults.filter((fault) => fault !== undefined).map((fault) => `${name} ${fault}`)
}

/** Why jobs.json is refused, and nothing when it is not. */
export function faultsOf(jobs: Jobs, checks: Known[]): string[] {
  const twice = checks.flatMap((check) => {
    const takers = Object.keys(jobs).filter((name) => checksOf(jobs[name]!, [check]).length > 0)
    return takers.length > 1 ? [`${check.name} stands in two jobs: ${takers.join(" and ")}.`] : []
  })
  return [...Object.entries(jobs).flatMap(([name, job]) => jobFaults(name, job, checks)), ...twice]
}
