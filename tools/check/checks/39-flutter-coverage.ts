// Every component whose contract says so is complete in Flutter: its code, its passing cases, its page in
// the gallery and its page in the documentation. coverage.ts says what each of them is. The check of the
// tests, which comes first, has taken away what an earlier run wrote of the cases.

import { coverageOn } from "../coverage"
import type { CheckInput, CheckResult } from "../types"

export const part = "flutter"
export const records = "reads"

export const run = (input: CheckInput): CheckResult => coverageOn("flutter", input)
