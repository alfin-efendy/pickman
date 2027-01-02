#!/usr/bin/env bun
// bun tools/ci/plan.ts [--workflow <ci|security>] --event <event> --private <true|false> [--changed <file>]:
// which jobs a run of ci.yml needs, with the checks and the shares of each, and which parts the join asks
// for records of. With --workflow security it decides on the jobs of security.yml, which have no checks and
// no shares. It prints JSON. The file holds one changed path in each line, and both paths of a moved file.
// Whatever cannot be found out selects everything.

import { readFileSync } from "node:fs"
import { basename } from "node:path"
import { parseArgs } from "node:util"

import { PARTS, type Part } from "../check/types"
import { checksOf, readChecks, readJobs, REST, type Job, type Jobs, type Known } from "./jobs"

export type Facts = { event: string; private: boolean; changed?: string[] }

export type Planned = { run: boolean; checks: string[]; shares: string[] }
export type Plan = { jobs: Record<string, Planned>; join: Part[] }

const PLATFORMS: Part[] = ["web", "flutter", "rust"]

/** The jobs that run all of their checks, whatever platform a change of code is in. */
const EVERY_CODE = ["static", "tools"]

const OFF: Planned = { run: false, checks: [], shares: [] }

/** A file below docs/specs/ that no test reads. */
const isSpecOnly = (path: string) =>
  path.startsWith("docs/specs/") &&
  !path
    .split("/")
    .slice(2, -1)
    .some((folder) => folder === "contracts" || folder === "mockups")

/** The parts whose checks a run needs. Only a pull request is narrowed by the paths it changes. */
function partsOf({ event, changed }: Facts): readonly Part[] {
  if (event !== "pull_request" || changed === undefined || changed.length === 0) return PARTS
  const code = changed.filter((path) => !isSpecOnly(path))
  if (code.length === 0) return ["design"]
  const platform = PLATFORMS.find((name) => code.every((path) => path.startsWith(`${name}/`)))
  return platform === undefined ? PARTS : ["design", "quality", platform]
}

const planned = (checks: string[], count: number): Planned => ({
  run: true,
  checks,
  shares: Array.from({ length: count }, (_, at) => `${at + 1}/${count}`),
})

const countOf = (job: Job, facts: Facts) => job.shares?.[facts.private ? "private" : "public"] ?? 1

/** A push to main runs Static, and builds the Rust workspace without a check. */
function onPush(name: string, job: Job, facts: Facts, checks: Known[]): Planned {
  if (name === "rust") return planned([], 1)
  if (name !== "static") return OFF
  return planned(
    checksOf(job, checks).map((check) => check.name),
    countOf(job, facts),
  )
}

function onChange(name: string, job: Job, facts: Facts, checks: Known[]): Planned {
  // In a private repository a minute of Windows costs twice one of Linux. In a public one both are free.
  if (name === "pictures-egui" && facts.private) return OFF
  const parts = partsOf(facts)
  const everyCheck = EVERY_CODE.includes(name) && parts.includes("quality")
  const ran = checksOf(job, checks).filter((check) => everyCheck || parts.includes(check.part))
  if (ran.length === 0) return OFF
  return planned(
    ran.map((check) => check.name),
    countOf(job, facts),
  )
}

export function plan(facts: Facts, jobs: Jobs, checks: Known[]): Plan {
  const assigned = Object.values(jobs).flatMap((job) => checksOf(job, checks))
  const rest = checks.filter((check) => !assigned.includes(check)).map((check) => check.name)
  const decide = facts.event === "push" ? onPush : onChange
  const decided = Object.fromEntries(
    Object.entries({ ...jobs, [REST]: { checks: rest } }).map(([name, job]) => [
      name,
      decide(name, job, facts, checks),
    ]),
  )
  const ran = new Set(Object.values(decided).flatMap((job) => job.checks))
  const written = checks.filter((check) => check.records === "writes" && ran.has(check.name))
  return { jobs: decided, join: PARTS.filter((part) => written.some((check) => check.part === part)) }
}

export type SecurityPlan = { jobs: Record<string, Pick<Planned, "run">> }

/** What the scanners of the dependencies read, and what decides how they read it. */
const DEPENDENCIES = [
  "bun.lock",
  "flutter/gallery/pubspec.lock",
  "rust/Cargo.lock",
  "osv-scanner.toml",
  "rust/deny.toml",
  ".github/workflows/security.yml",
]
const MANIFESTS = ["package.json", "pubspec.yaml", "Cargo.toml"]

/**
 * Whether the dependencies are scanned. A new advisory must not block a change that has nothing to do with
 * it, so a pull request and a push are narrowed by the paths they change.
 */
function scansDependencies({ event, changed }: Facts): boolean {
  if (event !== "pull_request" && event !== "push") return true
  if (changed === undefined || changed.length === 0) return true
  return changed.some((path) => DEPENDENCIES.includes(path) || MANIFESTS.includes(basename(path)))
}

/**
 * Which jobs of security.yml a run needs, of those that do not run every time. GitHub runs CodeQL free of
 * charge for a public repository only.
 */
export const planSecurity = (facts: Facts): SecurityPlan => ({
  jobs: { dependencies: { run: scansDependencies(facts) }, codeql: { run: !facts.private } },
})

/**
 * What `bun run check` is given, once for each check, in one share of a job. A check that cannot be split
 * runs in the first share.
 */
export function argumentsOf(names: string[], share: string, checks: Known[]): string[][] {
  const [index, count] = share.split("/")
  return names.flatMap((name) => {
    const splits = checks.find((check) => check.name === name)?.splits === true
    if (splits && count !== "1") return [["--only", name, "--shard", share]]
    return index === "1" ? [["--only", name]] : []
  })
}

/** The paths of the file, or nothing when it cannot be read. */
function changedIn(file: string | undefined): string[] | undefined {
  if (file === undefined) return undefined
  try {
    return readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((path) => path !== "")
  } catch {
    return undefined
  }
}

const USAGE =
  "bun tools/ci/plan.ts [--workflow <ci|security>] --event <event> --private <true|false> [--changed <file>]"

function asked(args: string[]): { workflow: string; facts: Facts } {
  const options = {
    workflow: { type: "string", default: "ci" },
    event: { type: "string" },
    private: { type: "string" },
    changed: { type: "string" },
  } as const
  const { values } = parseArgs({ args, options })
  const { workflow, event } = values
  if (!["ci", "security"].includes(workflow)) throw new Error(USAGE)
  if (!event || (values.private !== "true" && values.private !== "false")) throw new Error(USAGE)
  return {
    workflow,
    facts: { event, private: values.private === "true", changed: changedIn(values.changed) },
  }
}

if (import.meta.main) {
  let wanted: ReturnType<typeof asked>
  try {
    wanted = asked(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(2)
  }
  const { workflow, facts } = wanted
  const decided = workflow === "security" ? planSecurity(facts) : plan(facts, readJobs(), await readChecks())
  console.log(JSON.stringify(decided))
}
