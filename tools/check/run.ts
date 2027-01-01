// The entrance of the check, without the process around it.
// It finds the checks by their folder and runs one at a time, because each waits for the tool that it
// starts. The parts take turns, and the checks of a part run in the order of their file names. No check
// starts before the one that runs has ended, also one that waits, so the seconds of a check are its own.
// The lines of a part are printed under its name.

import { existsSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { PARTS, isPart } from "./types"
import type { Check, CheckInput, CheckResult, Part } from "./types"
import { readVersions } from "./versions"

export const REPOSITORY_ROOT = resolve(import.meta.dir, "..", "..")

export type CheckOptions = {
  /** The root of the repository to check. */
  root?: string
  /** The parts to run. Empty means all five. */
  parts?: string[]
  /** The one check to run, named as its file without `.ts`. It stands alone, without parts. */
  only?: string
  /** Where the checks stand. One file each, exporting part and run(). */
  checksDir?: string
  log?: (line: string) => void
}

export type CheckRun = { code: number; failures: number; notes: number; checks: number }

/**
 * Every module of a folder, in the order of the file names, or only the one of that name. Tests are not
 * modules of it.
 */
async function modulesOf(folder: string, only?: string): Promise<{ file: string; module: Check }[]> {
  const names = (existsSync(folder) ? readdirSync(folder) : [])
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .filter((name) => only === undefined || name === `${only}.ts`)
    .sort()
  const modules: { file: string; module: Check }[] = []
  for (const name of names) {
    const module = (await import(pathToFileURL(join(folder, name)).href)) as Check
    if (!isPart(module.part as string)) throw new Error(`the check ${name} exports no part of the check`)
    if (typeof module.run !== "function") throw new Error(`the check ${name} exports no run()`)
    modules.push({ file: name, module })
  }
  return modules
}

const count = (many: number, one: string) => `${many} ${one}${many === 1 ? "" : "s"}`

/** Runs a job when the one before it has ended. A job must not throw. */
type Turn = <T>(job: () => Promise<T>) => Promise<T>

function turns(): Turn {
  let last: Promise<unknown> = Promise.resolve()
  return <T>(job: () => Promise<T>) => {
    const mine = last.then(job)
    last = mine
    return mine
  }
}

/** One check, with the seconds from its start to its end. */
async function runCheck(
  file: string,
  module: Check,
  input: CheckInput,
): Promise<{ result: CheckResult; seconds: string }> {
  let result: CheckResult
  const started = performance.now()
  try {
    result = await module.run(input)
  } catch (error) {
    // A tool that starts and breaks down is a failure, never a part left out.
    result = {
      failures: [
        { place: file, reason: `broke down: ${error instanceof Error ? error.message : String(error)}` },
      ],
      notes: [],
    }
  }
  return { result, seconds: ((performance.now() - started) / 1000).toFixed(1) }
}

/** One part: its checks in the order of their file names, each failure under its own check. */
async function runPart(
  part: Part,
  checks: { file: string; module: Check }[],
  input: CheckInput,
  turn: Turn,
): Promise<{ lines: string[]; failures: number; notes: number }> {
  const lines: string[] = [part]
  let failures = 0
  let notes = 0
  for (const { file, module } of checks) {
    const { result, seconds } = await turn(() => runCheck(file, module, input))
    lines.push(`  ${result.failures.length === 0 ? "ok" : "failed"}  ${file} (${seconds} s)`)
    for (const failure of result.failures) lines.push(`    ${failure.place}: ${failure.reason}`)
    for (const note of result.notes) lines.push(`    note  ${note}`)
    failures += result.failures.length
    notes += result.notes.length
  }
  if (checks.length === 0) lines.push("  ok  no check of this part yet")
  return { lines, failures, notes }
}

export async function check(options: CheckOptions = {}): Promise<CheckRun> {
  const root = options.root ?? REPOSITORY_ROOT
  const log = options.log ?? ((line: string) => console.log(line))
  const asked = (options.parts ?? []).filter((name) => name.length > 0)
  const only = options.only
  const refuse = (fault: string): CheckRun => {
    log(`bun run check: ${fault}`)
    return { code: 2, failures: 0, notes: 0, checks: 0 }
  }
  const named = PARTS.join(", ").replace(/, ([^,]*)$/, " and $1")
  if (only === "") return refuse("--only needs the name of a check, which is its file without .ts.")
  if (only !== undefined && asked.length > 0)
    return refuse(`--only stands alone, without ${asked.join(", ")}.`)
  const outside = asked.filter((name) => !isPart(name))
  if (outside.length > 0) {
    return refuse(`${outside.join(", ")} is no part of the check. The parts are ${named}.`)
  }
  const checksDir = options.checksDir ?? join(import.meta.dir, "checks")
  const found = await modulesOf(checksDir, only)
  if (only !== undefined && found.length === 0) {
    return refuse(`${only} is no check. A check is named as its file in tools/check/checks/ without .ts.`)
  }
  const parts: Part[] =
    only !== undefined
      ? found.map((entry) => entry.module.part)
      : asked.length > 0
        ? (asked as Part[])
        : [...PARTS]
  const parted = `the part${asked.length === 1 ? "" : "s"} ${asked.join(", ")}`
  const args = only !== undefined ? ` --only ${only}` : asked.map((name) => ` ${name}`).join("")
  log(
    only !== undefined
      ? `bun run check${args}: that check only.`
      : asked.length > 0
        ? `bun run check${args}: ${parted} only.`
        : `bun run check: ${named}.`,
  )
  log("")

  const input: CheckInput = { root, versions: readVersions(root) }

  let failures = 0
  let notes = 0
  let checks = 0
  const turn = turns()
  await Promise.all(
    parts.map(async (part) => {
      const ours = found.filter((entry) => entry.module.part === part)
      const done = await runPart(part, ours, input, turn)
      // The whole block of a part is printed at once, so two parts cannot mix their lines.
      for (const line of done.lines) log(line)
      log("")
      failures += done.failures
      notes += done.notes
      checks += ours.length
    }),
  )

  const where = asked.length > 0 ? ` of ${parted}` : ` of ${count(parts.length, "part")}`
  log(
    `bun run check${args}: ${failures === 0 ? "no failure" : count(failures, "failure")} in ${count(checks, "check")}${only !== undefined ? "" : where}.`,
  )
  return { code: failures === 0 ? 0 : 1, failures, notes, checks }
}
