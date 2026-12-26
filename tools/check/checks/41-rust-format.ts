// rustfmt reads every tracked Rust file with the settings of rust/rustfmt.toml.
// The generated Rust is left alone here: its writer is pinned to write what rustfmt would, in
// tools/generate/writers/rust.test.ts, and `bun run generate` is what mends it.

import { join } from "node:path"

import { brokeDownReason, start } from "../tool"
import { inGroups, trackedOfKind } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

export function run(input: CheckInput): CheckResult {
  const files = trackedOfKind(input.root, [".rs"])
  if (files.length === 0) return { failures: [], notes: ["no Rust file for rustfmt to read"] }

  const settings = join(input.root, "rust", "rustfmt.toml")
  const failures: Failure[] = []
  for (const group of inGroups(files)) {
    const ran = start(["rustfmt", "--check", "--config-path", settings, ...group], { cwd: input.root })
    if (ran.missing) {
      return {
        failures: [
          { place: "rustfmt", reason: "rustfmt is not on the PATH. Run `rustup component add rustfmt`." },
        ],
        notes: [],
      }
    }
    // rustfmt writes "Diff in <path>:<line>:" for every file it would change, the path absolute
    // and on Windows with the \\?\ that lifts the limit on its length.
    const root = `${input.root.replaceAll("\\", "/")}/`
    const named = new Set<string>()
    for (const line of ran.text.split("\n")) {
      const said = /^Diff in (.+?):\d+:$/.exec(line.trim())
      if (!said) continue
      const path = (said[1] as string).replaceAll("\\", "/").replace(/^\/\/\?\//, "")
      named.add(path.startsWith(root) ? path.slice(root.length) : path)
    }
    for (const file of named) {
      failures.push({
        place: file,
        reason: "rustfmt would change this file. Run `cargo fmt --all` in rust/.",
      })
    }
    if (ran.code !== 0 && named.size === 0) {
      failures.push({ place: "rustfmt", reason: brokeDownReason("rustfmt --check", ran) })
    }
  }
  return { failures, notes: [] }
}
