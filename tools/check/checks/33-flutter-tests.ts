// Every test of every package below flutter/. A package without a test folder is a note: the
// ticket that writes its tests is still to come.

import { existsSync } from "node:fs"
import { join } from "node:path"

import { flutterPackages } from "../packages"
import { brokeDownReason, missingReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"

type Event = {
  type?: string
  test?: { id?: number; name?: string; url?: string | null; root_url?: string | null }
  testID?: number
  result?: string
  hidden?: boolean
}

/** What the reporter of Dart says, one JSON object per line, with the carriage returns taken out. */
function events(text: string): Event[] {
  return text
    .replaceAll("\r", "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{") && line.endsWith("}"))
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Event]
      } catch {
        return []
      }
    })
}

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const notes: string[] = []
  for (const unit of flutterPackages(input.root)) {
    const where = join(input.root, ...unit.split("/"))
    if (!existsSync(join(where, "test"))) {
      notes.push(`${unit} has no test folder yet`)
      continue
    }
    const ran = start(["flutter", "test", "--reporter", "json"], { cwd: where })
    if (ran.missing) {
      return {
        failures: [{ place: "flutter", reason: missingReason("Flutter", input.versions.flutter) }],
        notes: [],
      }
    }
    if (ran.code === 0) continue

    const said = events(ran.text)
    const names = new Map<number, Event["test"]>()
    for (const event of said)
      if (event.type === "testStart" && event.test?.id !== undefined) names.set(event.test.id, event.test)
    const before = failures.length
    for (const event of said) {
      if (event.type !== "testDone" || event.hidden === true) continue
      if (event.result !== "failure" && event.result !== "error") continue
      const test = names.get(event.testID ?? -1)
      const url = (test?.url ?? test?.root_url ?? "").replace(/^file:\/\/\/?/, "")
      const file = url === "" ? unit : `${unit}/${url.slice(where.replaceAll("\\", "/").length + 1)}`
      failures.push({ place: file, reason: `the test "${test?.name ?? "of no name"}" fails` })
    }
    if (failures.length === before) {
      failures.push({ place: unit, reason: brokeDownReason(`flutter test in ${unit}`, ran) })
    }
  }
  return { failures, notes }
}
