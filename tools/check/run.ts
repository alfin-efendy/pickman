// The entrance of the check, without the process around it.
// It finds the checks by their folder and runs one at a time, because each waits for the tool that it
// starts. The parts take turns, and the checks of a part run in the order of their file names. No check
// starts before the one that runs has ended, also one that waits, so the seconds of a check are its own.
// The lines of a part are printed under its name. A check that can be split runs one share of its tests,
// and a join puts the records of the shares together before the checks that read them run.

import { existsSync, readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { joinRecords } from "./join"
import { PARTS, isPart } from "./types"
import type { Check, CheckInput, CheckResult, Part, Share } from "./types"
import { readVersions } from "./versions"

export const REPOSITORY_ROOT = resolve(import.meta.dir, "..", "..")

export type CheckOptions = {
  /** The root of the repository to check. */
  root?: string
  /** The parts to run. Empty means all five. */
  parts?: string[]
  /** The one check to run, named as its file without `.ts`. It stands alone, without parts. */
  only?: string
  /** The share of that check to run, as `<i>/<n>`. It needs `only`. */
  shard?: string
  /** A folder with the records of the shares. Then only the checks that read records run, on all of them. */
  join?: string
  /** Where the checks stand. One file each, exporting part and run(). */
  checksDir?: string
  log?: (line: string) => void
}

/** The share that `<i>/<n>` names, with `i` from 1 to `n`, or nothing when it names none. */
function shareOf(text: string): Share | undefined {
  const [, index, count] = /^(\d+)\/(\d+)$/.exec(text)?.map(Number) ?? []
  return index !== undefined && count !== undefined && index >= 1 && index <= count
    ? { index, count }
    : undefined
}

export type CheckRun = { code: number; failures: number; notes: number; checks: number }

/**
 * Every module of a folder, in the order of the file names, or only the one of that name. Tests are not
 * modules of it.
 */
export async function modulesOf(folder: string, only?: string): Promise<{ file: string; module: Check }[]> {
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
  none: string,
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
  if (checks.length === 0) lines.push(`  ok  ${none}`)
  return { lines, failures, notes }
}

const NAMED = PARTS.join(", ").replace(/, ([^,]*)$/, " and $1")

/** What was asked for. */
type Asked = {
  asked: string[]
  only: string | undefined
  shard: string | undefined
  shares: string | undefined
  share: Share | undefined
  /** The folder with the records of the shares, from the root. */
  folder: string | undefined
}

/** Why `--only` and `--join` cannot be taken as they are written, if they cannot. */
function faultOfOnly({ asked, only, shares }: Asked): string | undefined {
  if (only === "") return "--only needs the name of a check, which is its file without .ts."
  if (only !== undefined && asked.length > 0) return `--only stands alone, without ${asked.join(", ")}.`
  if (only !== undefined && shares !== undefined) return "--only stands alone, without --join."
  if (shares === "") return "--join needs the folder with the records of the shares."
  return undefined
}

/** Why `--shard` cannot be taken as it is written, if it cannot. */
function faultOfShard({ only, shard, share }: Asked): string | undefined {
  if (shard === "") return "--shard needs a share, such as 1/2."
  if (shard !== undefined && only === undefined)
    return "--shard needs --only, which names the check to split."
  if (shard !== undefined && share === undefined)
    return `${shard} is no share. A share is <i>/<n>, from 1/<n> to <n>/<n>.`
  return undefined
}

/** Why the parts or the folder of the records do not stand, if they do not. */
function faultOfNames({ asked, shares, folder }: Asked): string | undefined {
  const outside = asked.filter((name) => !isPart(name))
  if (outside.length > 0) {
    return `${outside.join(", ")} is no part of the check. The parts are ${NAMED}.`
  }
  if (folder !== undefined && !(existsSync(folder) && statSync(folder).isDirectory()))
    return `--join: ${shares} is no folder.`
  return undefined
}

/** Why the checks that were found cannot be run as asked, if they cannot. */
function faultOfFound({ only, share }: Asked, found: { module: Check }[]): string | undefined {
  if (only !== undefined && found.length === 0) {
    return `${only} is no check. A check is named as its file in tools/check/checks/ without .ts.`
  }
  if (share !== undefined && found.some((entry) => entry.module.splits !== true)) {
    return `${only} cannot be split, so it takes no --shard.`
  }
  return undefined
}

function askedOf(options: CheckOptions, root: string): Asked {
  const { only, shard, join: shares } = options
  return {
    asked: (options.parts ?? []).filter((name) => name.length > 0),
    only,
    shard,
    shares,
    share: shard === undefined ? undefined : shareOf(shard),
    folder: shares === undefined ? undefined : resolve(root, shares),
  }
}

/** The parts that take their turn. */
function partsOf({ asked, only, folder }: Asked, found: { module: Check }[]): Part[] {
  if (only !== undefined) return found.map((entry) => entry.module.part)
  if (asked.length > 0) return asked as Part[]
  return PARTS.filter((part) => folder === undefined || found.some((entry) => entry.module.part === part))
}

const partedOf = ({ asked }: Asked) => `the part${asked.length === 1 ? "" : "s"} ${asked.join(", ")}`

/** What stands behind `bun run check` in the first and in the last line. */
function argumentsOf({ asked, only, shard, shares, share }: Asked): string {
  if (only !== undefined) return ` --only ${only}${share === undefined ? "" : ` --shard ${shard}`}`
  return `${asked.map((name) => ` ${name}`).join("")}${shares === undefined ? "" : ` --join ${shares}`}`
}

/** The first line, which says what runs. */
function headingOf(request: Asked): string {
  const { asked, only, share, folder } = request
  const args = argumentsOf(request)
  const parted = partedOf(request)
  const shared = share === undefined ? "" : `, share ${share.index} of ${share.count}`
  if (only !== undefined) return `bun run check${args}: that check only${shared}.`
  if (folder !== undefined)
    return `bun run check${args}: the checks that read the records${asked.length > 0 ? ` of ${parted}` : ""}.`
  return asked.length > 0 ? `bun run check${args}: ${parted} only.` : `bun run check: ${NAMED}.`
}

export async function check(options: CheckOptions = {}): Promise<CheckRun> {
  const root = options.root ?? REPOSITORY_ROOT
  const log = options.log ?? ((line: string) => console.log(line))
  const request = askedOf(options, root)
  const { asked, only, share, folder } = request
  const refuse = (fault: string): CheckRun => {
    log(`bun run check: ${fault}`)
    return { code: 2, failures: 0, notes: 0, checks: 0 }
  }
  const fault = faultOfOnly(request) ?? faultOfShard(request) ?? faultOfNames(request)
  if (fault !== undefined) return refuse(fault)
  const checksDir = options.checksDir ?? join(import.meta.dir, "checks")
  const all = await modulesOf(checksDir, only)
  const found = folder === undefined ? all : all.filter((entry) => entry.module.records === "reads")
  const unfit = faultOfFound(request, found)
  if (unfit !== undefined) return refuse(unfit)
  const parts = partsOf(request, found)
  log(headingOf(request))
  log("")

  const input: CheckInput = { root, versions: readVersions(root), share }
  if (folder !== undefined) joinRecords(root, folder)
  const none = folder === undefined ? "no check of this part yet" : "no check of this part reads records"

  let failures = 0
  let notes = 0
  let checks = 0
  const turn = turns()
  await Promise.all(
    parts.map(async (part) => {
      const ours = found.filter((entry) => entry.module.part === part)
      const done = await runPart(part, ours, input, turn, none)
      // The whole block of a part is printed at once, so two parts cannot mix their lines.
      for (const line of done.lines) log(line)
      log("")
      failures += done.failures
      notes += done.notes
      checks += ours.length
    }),
  )

  const where = asked.length > 0 ? ` of ${partedOf(request)}` : ` of ${count(parts.length, "part")}`
  log(
    `bun run check${argumentsOf(request)}: ${failures === 0 ? "no failure" : count(failures, "failure")} in ${count(checks, "check")}${only !== undefined ? "" : where}.`,
  )
  return { code: failures === 0 ? 0 : 1, failures, notes, checks }
}
