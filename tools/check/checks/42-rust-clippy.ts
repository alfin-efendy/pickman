// cargo clippy over the whole workspace, every target, with the lints of rust/Cargo.toml.
// A warning is a failure here, of clippy and of the compiler: the kit denies unwrap and expect
// outside tests, and forbids unsafe code, so nothing they say may pass unseen. What stands in a
// file that git does not track is a note. A second run reads the bodies of the tests, for their
// complexity alone.

import { join } from "node:path"

import { placeIn } from "../place"
import { withoutTestMarks } from "../test-bodies"
import { brokeDownReason, missingReason, start } from "../tool"
import type { Ran } from "../tool"
import { byTracked } from "../tracked"
import type { Finding } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

/** What cargo says at the end of findings it has named with their file already. */
const SUMMARY = /^error: (`[^`]+` \(.+\) generated \d+ warning|warnings are denied by |could not compile `)/

/**
 * The short format writes one line per finding: path:line:column: error|warning: what it is. The path
 * is that of a Rust file, or of rust/clippy.toml when clippy cannot read its settings.
 */
function findingsOf(ran: Ran, root: string): Finding[] {
  const findings: Finding[] = []
  for (const line of ran.text.split("\n")) {
    const said = /^(.+?):(\d+):(\d+): (error|warning)(\[[^\]]+\])?: (.*)$/.exec(line.trim())
    if (!said) continue
    findings.push({
      file: placeIn(root, said[1] as string, "rust"),
      at: `${said[2]}:${said[3]}`,
      reason: `${said[4]}: ${said[6]}`,
    })
  }
  return findings
}

const CLIPPY = [
  "cargo",
  "clippy",
  "--workspace",
  "--all-targets",
  "--keep-going",
  "--message-format",
  "short",
]

const failed = (place: string, reason: string): CheckResult => ({ failures: [{ place, reason }], notes: [] })

export function run(input: CheckInput): CheckResult {
  // Cargo denies the warnings rather than the compiler (`-- -D warnings`): a crate with a warning
  // still compiles that way, so the crates that build on it are read in the same run.
  const ran = start([...CLIPPY, "--config", 'build.warnings="deny"'], { cwd: join(input.root, "rust") })
  if (ran.missing) return failed("cargo", missingReason("cargo", input.versions.rust))

  const ofAll = findingsOf(ran, input.root)
  // Cargo gave up before it read a file, over a manifest or a build script, and says why below its
  // first line.
  if (ran.code !== 0 && ofAll.length === 0)
    return failed("cargo clippy", brokeDownReason("cargo clippy", ran))

  // The copy holds functions that nothing calls, so only what this run says of complexity counts.
  const copy = withoutTestMarks(input.root)
  const bodies = start([...CLIPPY, "--target-dir", copy.target], { cwd: copy.workspace })
  const ofTests = findingsOf(bodies, input.root).filter(({ reason }) =>
    reason.includes("cognitive complexity"),
  )
  if (ran.code === 0 && bodies.code !== 0)
    return failed("cargo clippy", brokeDownReason("cargo clippy over the bodies of the tests", bodies))

  const findings = [...ofAll, ...ofTests]
  if (findings.length === 0) return { failures: [], notes: [] }
  const { failures, notes } = byTracked(input.root, findings)
  const errors = ran.text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^error(\[\w+\])?: /.test(line))
  const ofNoFile: Failure[] = errors
    .filter((line) => !SUMMARY.test(line))
    .map((line) => ({ place: "cargo clippy", reason: line }))
  if (failures.length === 0) {
    // Only loose files are to blame. That is no failure, unless one of them keeps a library from
    // compiling: then nobody has read what builds on that library.
    for (const line of errors.filter((entry) =>
      /^error: could not compile .*\((lib|build script)\)/.test(entry),
    ))
      ofNoFile.push({ place: "cargo clippy", reason: `${line}, so what builds on it was not read` })
  }
  return { failures: [...failures, ...ofNoFile], notes }
}
