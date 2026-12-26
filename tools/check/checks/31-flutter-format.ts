// dart format reads every tracked Dart file. The generated Dart is left alone: `bun run generate`
// writes it, and the check for generated files is what holds it to its writer.

import { brokeDownReason, start } from "../tool"
import { inGroups, trackedOfKind } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"

export function run(input: CheckInput): CheckResult {
  const files = trackedOfKind(input.root, [".dart"])
  if (files.length === 0) return { failures: [], notes: ["no Dart file for dart format to read"] }

  const failures: Failure[] = []
  for (const group of inGroups(files)) {
    const ran = start(["dart", "format", "--output=none", "--set-exit-if-changed", ...group], {
      cwd: input.root,
    })
    if (ran.missing) {
      return {
        failures: [
          {
            place: "dart",
            reason: `Dart is not on the PATH. It comes with Flutter ${input.versions.flutter}.`,
          },
        ],
        notes: [],
      }
    }
    // dart format writes "Changed <path>" for every file it would change.
    const named = ran.text
      .split("\n")
      .map((line) => /^Changed (.+)$/.exec(line.trim())?.[1])
      .filter((path): path is string => path !== undefined)
      .map((path) => path.replaceAll("\\", "/"))
    for (const file of named) {
      failures.push({
        place: file,
        reason: "dart format would change this file. Run `dart format .` in flutter/.",
      })
    }
    if (ran.code !== 0 && named.length === 0) {
      failures.push({ place: "dart format", reason: brokeDownReason("dart format", ran) })
    }
  }
  return { failures, notes: [] }
}
