// The contracts of design/components/ and the examples of design/gallery/ keep the rules of
// design/component.schema.json, name only what exists, and can be read on what they stand on.

import { join } from "node:path"

import { readDesign } from "../../contracts/read"
import type { CheckInput, CheckResult } from "../types"

export const part = "design"

export function run(input: CheckInput): CheckResult {
  return { failures: readDesign(join(input.root, "design")).refusals, notes: [] }
}
