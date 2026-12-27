// Writes what the contracts give to Svelte: `look.ts` and `look.css` in the folder of each built
// component, and the file of the gallery that uses every option.

import { join } from "node:path"

import { readContracts } from "../../contracts/read"
import { isBuilt } from "../../contracts/types"
import { checkClasses, stylesheetOf } from "../look/svelte/css"
import { everyOption } from "../look/svelte/every-option"
import { lookOf } from "../look/svelte/look"
import { fileOf } from "../look/svelte/ts"
import type { GenerateInput, GeneratedFile } from "../types"

const LIBRARY = "web/svelte/src"

export function write({ root, tokens }: GenerateInput): GeneratedFile[] {
  const built = readContracts(join(root, "design")).filter((contract) => isBuilt(contract, "web"))
  checkClasses(built)
  return [
    ...built.flatMap((contract) => {
      const folder = `${LIBRARY}/${fileOf(contract.name)}`
      return [
        { path: `${folder}/look.ts`, content: lookOf(contract, tokens) },
        { path: `${folder}/look.css`, content: stylesheetOf(contract, tokens) },
      ]
    }),
    { path: "web/gallery/src/every-option.svelte", content: everyOption(built) },
  ]
}
