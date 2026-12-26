// dart format reads every tracked Dart file. The generated Dart is left alone: `bun run generate`
// writes it, and the check for generated files is what holds it to its writer.

import { placeIn } from "../place"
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
    // dart format writes "Changed <path>" for every file it would change, and for one it cannot
    // read "line 1, column 2 of <path>: <what is wrong>", as often as it stumbles over it.
    const unreadable = new Map<string, Failure>()
    let changed = 0
    for (const line of ran.text.split("\n").map((entry) => entry.trim())) {
      const would = /^Changed (.+)$/.exec(line)
      const broken = /^line (\d+), column (\d+) of (.+?): (.+)$/.exec(line)
      if (would) {
        changed += 1
        const file = placeIn(input.root, would[1] as string)
        // The file is named rather than the folder: `dart format .` would rewrite the generated Dart.
        failures.push({
          place: file,
          reason: `dart format would change this file. Run \`dart format ${file}\`.`,
        })
      } else if (broken) {
        const file = placeIn(input.root, broken[3] as string)
        if (unreadable.has(file)) continue
        unreadable.set(file, {
          place: `${file}:${broken[1]}:${broken[2]}`,
          reason: `dart format cannot read this file: ${broken[4]}`,
        })
      }
    }
    failures.push(...unreadable.values())
    // It ends with 1 when a file would change, and with another code when something went wrong.
    if (ran.code !== 0 && unreadable.size === 0 && (changed === 0 || ran.code !== 1)) {
      failures.push({ place: "dart format", reason: brokeDownReason("dart format", ran) })
    }
  }
  return { failures, notes: [] }
}
