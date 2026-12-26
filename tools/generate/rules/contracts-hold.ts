// The generator writes nothing while a contract or a gallery file breaks its rules.

import { join } from "node:path"

import { readDesign } from "../../contracts/read"
import type { GenerateInput, Refusal } from "../types"

export function refuse(input: GenerateInput): Refusal[] {
  return readDesign(join(input.root, "design"), input.tokens).refusals
}
