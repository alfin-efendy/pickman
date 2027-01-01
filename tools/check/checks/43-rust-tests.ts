// Every test of the Rust workspace: the units beside the code, the one integration binary of each
// crate, and the examples in the documentation. A new test is found by cargo itself.

import { rmSync } from "node:fs"
import { join } from "node:path"

import { isWhole, placeIn } from "../place"
import { brokeDownReason, missingReason, start } from "../tool"
import type { Ran } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"
export const records = "writes"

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
      // Cargo leaves the name of the crate out when the workspace holds one alone.
      const crate =
        /(?:^| )-p (\S+)/.exec(ended[1] as string)?.[1] ?? Object.keys(crates)[0] ?? "the workspace"
      const file = placeIn(root, binary, crates[crate] ?? "rust")
      for (const one of failed) {
        // A test in the documentation goes by the path, the item and the line it stands at.
        const documented = /^(.+?) - (.*?) ?\(line (\d+)\)/.exec(one)
        const at = placeIn(root, gaveUp.get(one) ?? "", "rust")
        failures.push(
          documented
            ? {
                place: `${placeIn(root, documented[1] as string, "rust")}:${documented[3]}`,
                reason: `the doc test of ${documented[2] || "the module"} fails`,
              }
            : {
                place: gaveUp.has(one) && !isWhole(at) ? at : file,
                reason: `the test ${one} of ${crate} fails`,
              },
        )
      }
      if (failed.length === 0) failures.push({ place: file, reason: "the tests of this file broke down" })
      next("")
    }
  }
  return failures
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

/** The folder of each crate of the workspace, by its name. */
function cratesOf(root: string): Record<string, string> {
  const ran = start(["cargo", "metadata", "--no-deps", "--format-version", "1"], { cwd: join(root, "rust") })
  if (ran.code !== 0) return {}
  const { packages } = JSON.parse(ran.out) as { packages: { name: string; manifest_path: string }[] }
  return Object.fromEntries(
    packages.map((one) => [one.name, placeIn(root, one.manifest_path).replace(/\/Cargo\.toml$/, "")]),
  )
}

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const unbuilt = new Set<string>()
  // The tests of the gallery write down what became of each case and of each sweep. What an earlier run
  // wrote must not stand for one that did not run now.
  for (const written of ["cases", "sweeps"]) {
    rmSync(join(input.root, "build", written, "egui"), { recursive: true, force: true })
  }
  // --all-targets leaves the documentation out, so its tests are a run of their own. Cargo stops at
  // the first binary with a failing test, unless it is told not to.
  for (const targets of ["--all-targets", "--doc"]) {
    const ran = start(["cargo", "test", "--workspace", targets, "--no-fail-fast"], {
      cwd: join(input.root, "rust"),
      oneStream: true,
    })
    if (ran.missing)
      return {
        failures: [{ place: "cargo", reason: missingReason("cargo", input.versions.rust) }],
        notes: [],
      }
    if (ran.code === 0) continue
    const read = fromCargoTest(ran, input.root, cratesOf(input.root))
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
      failures.push({ place: "cargo test", reason: brokeDownReason(`cargo test ${targets}`, ran) })
    }
  }
  return { failures, notes: [] }
}
