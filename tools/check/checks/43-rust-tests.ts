// Every test of the Rust workspace: the units beside the code, the one integration binary of each
// crate, and the examples in the documentation. A new test is found by cargo itself.
// A share of the check is a share of the crates, so all tests of one program are in one share.

import { rmSync } from "node:fs"
import { join } from "node:path"

import { isWhole, placeIn } from "../place"
import { brokeDownReason, missingReason, start } from "../tool"
import type { Ran } from "../tool"
import type { CheckInput, CheckResult, Failure, Share } from "../types"

export const part = "rust"
export const records = "writes"
export const splits = true

/**
 * Each test that failed, at the line where it gave up, or else at the file it was started from.
 * `ran` holds both streams in the order they were written, because cargo names the binary on one of
 * them and the binary its tests on the other. `crates` is the folder of each crate, by its name.
 */
export function fromCargoTest(ran: Ran, root: string, crates: Record<string, string>): Failure[] {
  const failures: Failure[] = []
  let binary = "" // The file of the tests that run now, inside its crate.
  let test = "" // The test whose output is being read.
  let listed: string[] = []
  let failed: string[] = []
  const gaveUp = new Map<string, string>()
  const next = (file: string) => {
    binary = file
    test = ""
    listed = []
    failed = []
    gaveUp.clear()
  }
  for (const line of ran.text.replaceAll("\r", "").split("\n")) {
    const running = /^\s+Running (?:unittests )?(.+?) \(.+\)$/.exec(line)
    const output = /^---- (.+) stdout ----$/.exec(line)
    const panicked = /^thread '.*' (?:\(\d+\) )?panicked at (.+?:\d+:\d+):$/.exec(line)
    const name = /^ {4}(\S.*)$/.exec(line)
    const ended = /^error: \w+ failed, to rerun pass `(.*)`$/.exec(line)
    const left = /^ {2}process didn't exit successfully: .*\((.+)\)$/.exec(line)
    if (running) next(running[1] as string)
    else if (/^\s+Doc-tests \S+$/.test(line)) next("")
    else if (output) test = output[1] as string
    else if (panicked && !gaveUp.has(test)) gaveUp.set(test, panicked[1] as string)
    else if (line === "failures:") listed = []
    else if (name) listed.push(name[1] as string)
    else if (/^test result: FAILED/.test(line)) failed = listed
    else if (left && failures.length > 0) (failures.at(-1) as Failure).reason += `: ${left[1]}`
    else if (ended) {
      const program = { command: ended[1] as string, binary, failed, gaveUp }
      failures.push(...failuresOfProgram(program, root, crates))
      next("")
    }
  }
  return failures
}

/** A program of tests that cargo says has failed, with what was read of it. */
type Program = {
  /** What cargo says to run it again with. */
  command: string
  binary: string
  failed: string[]
  /** Where a test gave up, by its name. */
  gaveUp: Map<string, string>
}

/** The failures of one program of tests, one for each of its tests that failed. */
function failuresOfProgram(program: Program, root: string, crates: Record<string, string>): Failure[] {
  const { command, binary, failed, gaveUp } = program
  // Cargo leaves the name of the crate out when the workspace holds one alone.
  const crate = /(?:^| )-p (\S+)/.exec(command)?.[1] ?? Object.keys(crates)[0] ?? "the workspace"
  const file = placeIn(root, binary, crates[crate] ?? "rust")
  if (failed.length === 0) return [{ place: file, reason: "the tests of this file broke down" }]
  return failed.map((one) => {
    // A test in the documentation goes by the path, the item and the line it stands at.
    const documented = /^(.+?) - (.*?) ?\(line (\d+)\)/.exec(one)
    if (documented) {
      return {
        place: `${placeIn(root, documented[1] as string, "rust")}:${documented[3]}`,
        reason: `the doc test of ${documented[2] || "the module"} fails`,
      }
    }
    const at = placeIn(root, gaveUp.get(one) ?? "", "rust")
    return { place: gaveUp.has(one) && !isWhole(at) ? at : file, reason: `the test ${one} of ${crate} fails` }
  })
}

/**
 * Each target that cargo could not build, with the errors that stand above that line. An error has the
 * place of its first arrow into the repository, because one inside a macro points into the library
 * first. An error of the linker has no arrow, and says in its last note what is wrong.
 */
export function fromCargoBuild(ran: Ran, root: string): { what: string; why: string }[] {
  const unbuilt: { what: string; why: string }[] = []
  type CompilerError = { what: string; at?: string; note?: string }
  let errors: CompilerError[] = []
  let read: CompilerError | undefined // The error whose lines are being read.
  for (const line of ran.text.replaceAll("\r", "").split("\n")) {
    const stuck = /^error: (could not compile .+)$/.exec(line)
    const error = /^error(?:\[\w+\])?: (.+)$/.exec(line)
    const arrow = /^\s*(?:-->|:::) (.+?)(:\d+(?::\d+)?)$/.exec(line)
    const note = /^\s+= note: (.+)$/.exec(line)
    if (stuck) {
      const why = errors.map(({ what, at, note }) =>
        at !== undefined ? `${at}: ${what}` : note !== undefined ? `${what}: ${note}` : what,
      )
      unbuilt.push({ what: stuck[1] as string, why: why.join(" / ") })
      errors = []
      read = undefined
    } else if (error) {
      read = { what: error[1] as string }
      errors.push(read)
    } else if (/^(warning|note|help)\b/.test(line)) read = undefined
    else if (read && arrow) {
      const at = `${placeIn(root, arrow[1] as string, "rust")}${arrow[2]}`
      if (read.at === undefined || (isWhole(read.at) && !isWhole(at))) read.at = at
    } else if (read && note) read.note = note[1] as string
  }
  return unbuilt
}

/** A crate of the workspace. `folder` is its own, from the root of the repository. */
type Crate = { name: string; folder: string; documented: boolean }

/** The crates of the workspace in the order of their names, and none when cargo cannot read it. */
export function workspaceCrates(root: string): { crates: Crate[]; ran: Ran } {
  const ran = start(["cargo", "metadata", "--no-deps", "--format-version", "1"], { cwd: join(root, "rust") })
  if (ran.code !== 0) return { crates: [], ran }
  const { packages } = JSON.parse(ran.out) as {
    packages: { name: string; manifest_path: string; targets: { doctest: boolean }[] }[]
  }
  const crates = packages.map((one) => ({
    name: one.name,
    folder: placeIn(root, one.manifest_path).replace(/\/Cargo\.toml$/, ""),
    documented: one.targets.some((target) => target.doctest),
  }))
  return { crates: crates.sort((one, other) => (one.name < other.name ? -1 : 1)), ran }
}

/** The crates of one share, dealt out one by one. So each crate, and each of its tests, is in one share. */
const cratesOfShare = (crates: Crate[], { index, count }: Share): Crate[] =>
  crates.filter((_, at) => at % count === index - 1)

/**
 * How `cargo test` is started, for the whole run or for one share of it. --all-targets leaves the
 * documentation out, so its tests are a run of their own. Cargo stops at the first binary with a failing
 * test, unless it is told not to. A share without a crate starts nothing: without a name, cargo would take
 * every crate. It starts no run of the documentation for programs alone, which cargo refuses.
 */
export function cargoTests(crates: Crate[], share?: Share): string[][] {
  const own = share === undefined ? undefined : cratesOfShare(crates, share)
  if (own?.length === 0) return []
  const which = own === undefined ? ["--workspace"] : own.flatMap(({ name }) => ["-p", name])
  const runs =
    own?.some(({ documented }) => documented) === false ? ["--all-targets"] : ["--all-targets", "--doc"]
  return runs.map((targets) => ["cargo", "test", ...which, targets, "--no-fail-fast"])
}

export function run(input: CheckInput): CheckResult {
  const { share } = input
  const failures: Failure[] = []
  const notes: string[] = []
  const unbuilt = new Set<string>()
  // The tests of the gallery write down what became of each case and of each sweep. What an earlier run
  // wrote must not stand for one that did not run now.
  for (const written of ["cases", "sweeps"]) {
    rmSync(join(input.root, "build", written, "egui"), { recursive: true, force: true })
  }
  const noCargo = {
    failures: [{ place: "cargo", reason: missingReason("cargo", input.versions.rust) }],
    notes: [],
  }
  const workspace = workspaceCrates(input.root)
  if (workspace.ran.missing) return noCargo
  // A share has to know the crates. The whole run leaves it to cargo test to say what is wrong.
  if (share !== undefined && workspace.ran.code !== 0) {
    const reason = brokeDownReason("cargo metadata", workspace.ran)
    return { failures: [{ place: "cargo metadata", reason }], notes }
  }
  const commands = cargoTests(workspace.crates, share)
  if (share !== undefined && commands.length === 0) {
    notes.push(`share ${share.index} of ${share.count} has no crate`)
  }
  const folders = Object.fromEntries(workspace.crates.map(({ name, folder }) => [name, folder]))
  for (const command of commands) {
    const ran = start(command, { cwd: join(input.root, "rust"), oneStream: true })
    if (ran.missing) return noCargo
    if (ran.code === 0) continue
    const read = fromCargoTest(ran, input.root, folders)
    failures.push(...read)
    if (read.length > 0) continue
    // Cargo starts no test while one of them does not build. Clippy links nothing and leaves out what
    // only a build computes, so the reason stands here too.
    const stuck = fromCargoBuild(ran, input.root)
    for (const { what, why } of stuck) {
      // A library says the same again in the second run, and is listed once.
      if (unbuilt.has(what)) continue
      unbuilt.add(what)
      failures.push({ place: "cargo test", reason: `${what}, so no test ran${why === "" ? "" : `: ${why}`}` })
    }
    if (stuck.length === 0) {
      failures.push({ place: "cargo test", reason: brokeDownReason(command.slice(0, -1).join(" "), ran) })
    }
  }
  return { failures, notes }
}
