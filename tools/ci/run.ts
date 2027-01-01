#!/usr/bin/env bun
// bun tools/ci/run.ts --plan <json> --repeat <file>, with --job <name> --share <i/n> or --join <folder>: the
// checks of one share of a job of ci.yml, or the join of its gate, each as a `bun run check` of its own. The
// plan is what plan.ts printed. The file gets the commands that failed, one a line, as a person repeats them.
// It ends with 0 when all passed, with 1 when one did not, and with 2 when it was asked wrongly.

import { rmSync, writeFileSync } from "node:fs"
import { parseArgs } from "node:util"

import { BUN } from "../check/tool"
import { readChecks, type Known } from "./jobs"
import { argumentsOf, type Plan } from "./plan"

type Asked = { job: string; share: string } | { join: string }

/** What `bun run check` is given, once for each command. */
export function commandsOf(plan: Plan, asked: Asked, checks: Known[]): string[][] {
  // A join without a part would run the checks of every part, also of those whose tests Plan did not select.
  if ("join" in asked) return plan.join.length === 0 ? [] : [[...plan.join, "--join", asked.join]]
  const job = plan.jobs[asked.job]
  if (job === undefined) throw new Error(`the plan has no job ${asked.job}`)
  return argumentsOf(job.checks, asked.share, checks)
}

/**
 * Runs every command, also after one that failed. The file holds the commands that failed and, while one
 * runs, that one too, so that a run which breaks off names it.
 */
export function runAll(
  commands: string[][],
  repeat: string,
  run: (args: string[]) => number | null,
  say: (line: string) => void,
): number {
  const failed: string[] = []
  const write = (lines: string[]) => {
    if (lines.length === 0) rmSync(repeat, { force: true })
    else writeFileSync(repeat, lines.map((line) => `${line}\n`).join(""))
  }
  for (const args of commands) {
    const line = `bun run check ${args.join(" ")}`
    write([...failed, line])
    if (run(args) !== 0) failed.push(line)
  }
  write(failed)
  if (commands.length === 0) say("This job has no check to run.")
  if (failed.length === 0) return 0
  say("To repeat what failed:")
  for (const line of failed) say(line)
  return 1
}

const USAGE =
  "bun tools/ci/run.ts --plan <json> --repeat <file> (--job <name> --share <i/n> | --join <folder>)"

if (import.meta.main) {
  const options = {
    plan: { type: "string" },
    repeat: { type: "string" },
    job: { type: "string" },
    share: { type: "string" },
    join: { type: "string" },
  } as const
  let commands: string[][]
  let repeat: string
  try {
    const { values } = parseArgs({ args: process.argv.slice(2), options })
    const { job, share, join } = values
    const asked = join ? { join } : job && share ? { job, share } : undefined
    if (!values.plan || !values.repeat || asked === undefined) throw new Error(USAGE)
    repeat = values.repeat
    commands = commandsOf(JSON.parse(values.plan) as Plan, asked, await readChecks())
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(2)
  }
  const start = (args: string[]) =>
    Bun.spawnSync([BUN, "run", "check", ...args], { stdio: ["ignore", "inherit", "inherit"] }).exitCode
  process.exit(runAll(commands, repeat, start, (line) => console.log(line)))
}
