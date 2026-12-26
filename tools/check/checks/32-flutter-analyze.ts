// flutter analyze reads every package below flutter/: the types, the unused imports, the lints.

import { join } from "node:path"

import { flutterPackages } from "../packages"
import { brokeDownReason, missingReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"

export function run(input: CheckInput): CheckResult {
  const packages = flutterPackages(input.root)
  if (packages.length === 0) return { failures: [], notes: ["no Flutter package to analyse"] }

  const failures: Failure[] = []
  for (const unit of packages) {
    const ran = start(["flutter", "analyze"], { cwd: join(input.root, ...unit.split("/")) })
    if (ran.missing) {
      return {
        failures: [{ place: "flutter", reason: missingReason("Flutter", input.versions.flutter) }],
        notes: [],
      }
    }
    if (ran.code === 0) continue
    // The analyzer writes "  error - what it is - path:line:column - the_lint".
    const before = failures.length
    for (const line of ran.text.split("\n")) {
      const said = /^(error|warning|info) - (.+?) - (\S+?):(\d+):(\d+) - (\S+)$/.exec(line.trim())
      if (!said) continue
      failures.push({
        place: `${unit}/${(said[3] as string).replaceAll("\\", "/")}:${said[4]}:${said[5]}`,
        reason: `${said[1]}: ${said[2]} (${said[6]})`,
      })
    }
    if (failures.length === before) {
      failures.push({ place: unit, reason: brokeDownReason(`flutter analyze in ${unit}`, ran) })
    }
  }
  return { failures, notes: [] }
}
