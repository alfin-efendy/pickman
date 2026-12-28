// The entrance of the check, without the process around it.
// It finds the checks by their folder and runs one at a time, because each waits for the tool that it
// starts. The parts take turns, and the checks of a part run in the order of their file names. The lines
// of a part are printed under its name.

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
  /** The parts to run. Empty means all four. */
  parts?: string[]
  /** Where the checks stand. One file each, exporting part and run(). */
  checksDir?: string
  log?: (line: string) => void
}

export type CheckRun = { code: number; failures: number; notes: number; checks: number }

/** Every module of a folder, in the order of the file names. Tests are not modules of it. */
async function modulesOf(folder: string): Promise<{ file: string; module: Check }[]> {
  const names = (existsSync(folder) ? readdirSync(folder) : [])
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .sort()
  const modules: { file: string; module: Check }[] = []
  for (const name of names) {
    const module = (await import(pathToFileURL(join(folder, name)).href)) as Check
    if (!isPart(module.part as string)) throw new Error(`the check ${name} exports no part of the four`)
    if (typeof module.run !== "function") throw new Error(`the check ${name} exports no run()`)
    modules.push({ file: name, module })
  }
  return modules
}

const count = (many: number, one: string) => `${many} ${one}${many === 1 ? "" : "s"}`

/** One part: its checks in the order of their file names, each failure under its own check. */
async function runPart(
  part: Part,
  checks: { file: string; module: Check }[],
  input: CheckInput,
): Promise<{ lines: string[]; failures: number; notes: number }> {
  const lines: string[] = [part]
  let failures = 0
  let notes = 0
  for (const { file, module } of checks) {
    let result: CheckResult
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
    lines.push(`  ${result.failures.length === 0 ? "ok" : "failed"}  ${file}`)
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
  const outside = asked.filter((name) => !isPart(name))
  const named = PARTS.join(", ").replace(/, ([^,]*)$/, " and $1")
  if (outside.length > 0) {
    log(`bun run check: ${outside.join(", ")} is no part of the check. The parts are ${named}.`)
    return { code: 2, failures: 0, notes: 0, checks: 0 }
  }
  const parts: Part[] = asked.length > 0 ? (asked as Part[]) : [...PARTS]
  const only = asked.length > 0 ? ` ${asked.join(" ")}` : ""
  log(
    asked.length > 0
      ? `bun run check${only}: the part${asked.length === 1 ? "" : "s"} ${asked.join(", ")} only.`
      : `bun run check: ${named}.`,
  )
  log("")

  const input: CheckInput = { root, versions: readVersions(root) }
  const found = await modulesOf(options.checksDir ?? join(import.meta.dir, "checks"))

  let failures = 0
  let notes = 0
  let checks = 0
  await Promise.all(
    parts.map(async (part) => {
      const ours = found.filter((entry) => entry.module.part === part)
      const done = await runPart(part, ours, input)
      // The whole block of a part is printed at once, so two parts cannot mix their lines.
      for (const line of done.lines) log(line)
      log("")
      failures += done.failures
      notes += done.notes
      checks += ours.length
    }),
  )

  const where =
    asked.length > 0
      ? `the part${asked.length === 1 ? "" : "s"} ${asked.join(", ")}`
      : count(parts.length, "part")
  log(
    `bun run check${only}: ${failures === 0 ? "no failure" : count(failures, "failure")} in ${count(checks, "check")} of ${where}.`,
  )
  return { code: failures === 0 ? 0 : 1, failures, notes, checks }
}
