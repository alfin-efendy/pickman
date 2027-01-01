// The complexity of Dart: a function of the product code with a cyclomatic complexity above the limit
// fails. dart_code_linter counts it. A function that cannot keep the limit without harm is marked with
// `// ignore: cyclomatic-complexity` on the line above it, and with the reason.

import { withDartLinter } from "../../quality/dart-linter"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "quality"

const LIMIT = 20
const METRIC = "cyclomatic-complexity"

type Metric = { metricsId: string; value: number; level: string }
type Report = {
  records: {
    path: string
    functions: Record<string, { codeSpan: { start: { line: number } }; metrics: Metric[] }>
  }[]
}

export function run(input: CheckInput): CheckResult {
  return withDartLinter(input, ({ files, ask }) => {
    const records = new Map(
      (ask<Report>(`analyze --${METRIC}=${LIMIT}`)?.records ?? []).map((record) => [
        record.path.replaceAll("\\", "/"),
        record,
      ]),
    )
    return files.flatMap((file): Failure[] => {
      const record = records.get(file)
      // A setting that hides a file would let every function in it pass.
      if (record === undefined)
        return [{ place: file, reason: "dart_code_linter did not read this file, so nothing is known of it" }]
      return Object.entries(record.functions).flatMap(([name, { codeSpan, metrics }]) =>
        metrics
          // The tool gives a marked function the level `none`.
          .filter(
            ({ metricsId, level }) => metricsId === METRIC && (level === "warning" || level === "alarm"),
          )
          .map(({ value }) => ({
            place: `${file}:${codeSpan.start.line}`,
            reason:
              `\`${name}\` has a cyclomatic complexity of ${value}, above ${LIMIT}. ` +
              'Split it, or accept it as "The part quality" in AGENTS.md says.',
          })),
      )
    })
  })
}
