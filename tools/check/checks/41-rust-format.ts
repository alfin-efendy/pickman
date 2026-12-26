// rustfmt reads every tracked Rust file with the settings of rust/rustfmt.toml.
// The generated Rust is left alone here: its writer is pinned to write what rustfmt would, in
// tools/generate/writers/rust.test.ts, and `bun run generate` is what mends it.

import { join } from "node:path"

import { placeIn } from "../place"
import { brokeDownReason, start } from "../tool"
import type { Ran } from "../tool"
import { inGroups, trackedOfKind } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

export function run(input: CheckInput): CheckResult {
  const files = trackedOfKind(input.root, [".rs"])
  if (files.length === 0) return { failures: [], notes: ["no Rust file for rustfmt to read"] }

  const settings = join(input.root, "rust", "rustfmt.toml")
  const read = (some: string[]) =>
    start(["rustfmt", "--check", "--config-path", settings, ...some], { cwd: input.root })

  const wouldChange = new Set<string>()
  const failures = new Map<string, Failure>()
  /** What rustfmt says of some files: those it would change, and those it cannot read. */
  const take = (some: string[], ran: Ran): void => {
    const wrong = /^error/im.test(ran.text)
    if (wrong && some.length > 1) {
      // It gives up at the second file it cannot read, so then every file is read on its own.
      for (const file of some) take([file], read([file]))
      return
    }
    // It writes "Diff in <path>:<line>:", the path whole, and follows a module into its file. A
    // file that is not among ours is one git does not track, or a generated one.
    let diffs = 0
    for (const line of ran.text.split("\n")) {
      const said = /^Diff in (.+?):\d+:$/.exec(line.trim())
      if (!said) continue
      diffs += 1
      const file = placeIn(input.root, said[1] as string)
      if (files.includes(file)) wouldChange.add(file)
    }
    if (!wrong && (ran.code === 0 || diffs > 0)) return
    // It writes "error: <what is wrong>", and below it " --> <path>:<line>:<column>".
    const said = /^error(?:\[\w+\])?: (.+)\r?\n\s*--> (.+?):(\d+:\d+)\r?$/m.exec(ran.text)
    const file = said ? placeIn(input.root, said[2] as string) : ""
    const place = files.includes(file) ? `${file}:${said?.[3]}` : (some[0] as string)
    failures.set(place, {
      place,
      reason: files.includes(file)
        ? `rustfmt cannot read this file: ${said?.[1]}`
        : brokeDownReason("rustfmt --check", ran),
    })
  }

  for (const group of inGroups(files)) {
    const ran = read(group)
    if (ran.missing) {
      return {
        failures: [
          { place: "rustfmt", reason: "rustfmt is not on the PATH. Run `rustup component add rustfmt`." },
        ],
        notes: [],
      }
    }
    take(group, ran)
  }
  return {
    failures: [
      ...[...wouldChange].map((place) => ({
        place,
        reason: "rustfmt would change this file. Run `cargo fmt --all` in rust/.",
      })),
      ...failures.values(),
    ],
    notes: [],
  }
}
