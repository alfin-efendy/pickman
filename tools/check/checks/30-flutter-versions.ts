// Flutter and the Dart inside it are the versions of versions.json.
// `flutter --version --machine` says both at once, and starting it proves the tool works.

import { brokeDownReason, missingReason, start } from "../tool"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"

export function run(input: CheckInput): CheckResult {
  const failures: Failure[] = []
  const ran = start(["flutter", "--version", "--machine"], { cwd: input.root })
  if (ran.missing) {
    return {
      failures: [{ place: "flutter", reason: missingReason("Flutter", input.versions.flutter) }],
      notes: [],
    }
  }
  if (ran.code !== 0) {
    return { failures: [{ place: "flutter", reason: brokeDownReason("flutter --version", ran) }], notes: [] }
  }

  // The machine-readable answer is JSON, after any line Flutter prints about itself beforehand.
  const text = ran.out.slice(ran.out.indexOf("{"))
  let said: { frameworkVersion?: string; dartSdkVersion?: string }
  try {
    said = JSON.parse(text) as { frameworkVersion?: string; dartSdkVersion?: string }
  } catch {
    return {
      failures: [
        { place: "flutter", reason: `flutter --version --machine says no versions: ${ran.text.trim()}` },
      ],
      notes: [],
    }
  }

  // Dart writes a build behind its version, such as 3.14.4 (build 3.14.4-edge).
  const dart = (said.dartSdkVersion ?? "").split(" ")[0]
  if (said.frameworkVersion !== input.versions.flutter) {
    failures.push({
      place: "flutter",
      reason: `Flutter ${said.frameworkVersion ?? "of no version"} stands on the PATH, and versions.json asks for Flutter ${input.versions.flutter}`,
    })
  }
  if (dart !== input.versions.dart) {
    failures.push({
      place: "flutter",
      reason: `Dart ${dart === "" ? "of no version" : dart} comes with it, and versions.json asks for Dart ${input.versions.dart}`,
    })
  }
  return { failures, notes: [] }
}
