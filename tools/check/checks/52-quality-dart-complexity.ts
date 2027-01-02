// The complexity of Dart: a function of the product code with a cyclomatic complexity above the limit
// fails. The parts of dart_code_linter count it, by tools/quality/dart-complexity.dart, because the
// reports of that tool lose all but the last of the functions of one name in a file. A function that
// cannot keep the limit without harm is marked with `// ignore: cyclomatic-complexity` on the line
// above it, and with the reason.

import { withDartLinter } from "../../quality/dart-linter"
import type { CheckInput, CheckResult } from "../types"

export const part = "quality"

const LIMIT = 20

type Counted = { functions: { path: string; line: number; name: string; complexity: number }[] }

export function run(input: CheckInput): CheckResult {
  return withDartLinter(input, ({ files, script }) =>
    script<Counted>("dart-complexity.dart", files)
      .functions.filter(({ complexity }) => complexity > LIMIT)
      .map(({ path, line, name, complexity }) => ({
        place: `${path}:${line}`,
        reason:
          `\`${name}\` has a cyclomatic complexity of ${complexity}, above ${LIMIT}. ` +
          'Split it, or accept it as "The part quality" in AGENTS.md says.',
      })),
  )
}
