// flutter analyze reads every package below flutter/: the types, the unused imports, the lints.
// A finding is a failure as long as git tracks its file, and else a note. An analyzer that breaks
// down, or says something that cannot be read here, is always a failure.

import { join } from "node:path"

import { flutterPackages } from "../packages"
import { placeIn } from "../place"
import { brokeDownReason, missingReason, start } from "../tool"
import type { Ran } from "../tool"
import { byTracked } from "../tracked"
import type { Finding, Reading } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"

/**
 * The analyzer writes "  error - what it is - path:line:column - the_lint" on Windows, and a dot
 * in place of each dash on every other system. Its last line counts what it found, so a finding
 * that could not be read here cannot go unseen.
 */
export function fromAnalyzer(ran: Ran, root: string, unit: string): Reading {
  const findings: Finding[] = []
  for (const line of ran.text.split("\n")) {
    const said = /^(error|warning|info) ([-•]) (.+) \2 (.+?):(\d+):(\d+) \2 (\S+)$/.exec(line.trim())
    if (!said) continue
    findings.push({
      file: placeIn(root, said[4] as string, unit),
      at: `${said[5]}:${said[6]}`,
      reason: `${said[1]}: ${said[3]} (${said[7]})`,
    })
  }
  const failures: Failure[] = []
  const counted = Number(/^(\d+) issues? found/m.exec(ran.text)?.[1] ?? -1)
  if (ran.code !== 0 && (findings.length === 0 || counted !== findings.length)) {
    failures.push({ place: unit, reason: brokeDownReason(`flutter analyze in ${unit}`, ran) })
  }
  return { findings, failures }
}

export function run(input: CheckInput): CheckResult {
  const packages = flutterPackages(input.root)
  if (packages.length === 0) return { failures: [], notes: ["no Flutter package to analyse"] }

  const findings: Finding[] = []
  const failures: Failure[] = []
  for (const unit of packages) {
    const ran = start(["flutter", "analyze"], { cwd: join(input.root, ...unit.split("/")) })
    if (ran.missing) {
      return {
        failures: [{ place: "flutter", reason: missingReason("Flutter", input.versions.flutter) }],
        notes: [],
      }
    }
    const read = fromAnalyzer(ran, input.root, unit)
    findings.push(...read.findings)
    failures.push(...read.failures)
  }
  const found = byTracked(input.root, findings)
  return { failures: [...found.failures, ...failures], notes: found.notes }
}
