// Every test of the Rust workspace: the units beside the code, the one integration binary of each
// crate, and the examples in the documentation. A new test is found by cargo itself.

import { join } from "node:path"

import { isWhole, placeIn } from "../place"
import { brokeDownReason, missingReason, start } from "../tool"
import type { Ran } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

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
    if (read.length === 0) {
      // Cargo starts no test while one of them does not compile. The check with clippy names the
      // file; a library says the same again in the second run, and is listed once.
      const stuck = [...ran.text.matchAll(/^error: (could not compile .+?)\r?$/gm)]
      for (const [, what] of stuck) read.push({ place: "cargo test", reason: `${what}, so no test ran` })
    }
    if (read.length === 0) {
      read.push({ place: "cargo test", reason: brokeDownReason(`cargo test ${targets}`, ran) })
    }
    for (const failure of read)
      if (!failures.some((one) => one.place === failure.place && one.reason === failure.reason))
        failures.push(failure)
  }
  return { failures, notes: [] }
}
