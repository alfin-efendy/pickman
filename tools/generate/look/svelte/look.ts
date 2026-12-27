// `look.ts` of one component: the types of its options, its defaults, its movements and its numbers.

import type { Contract } from "../../../contracts/types"
import type { Token } from "../../tokens"
import { GENERATED_BY } from "../../types"
import { motionOf, numbersOf } from "./motion"
import { defaultsOf, typesOf } from "./types"

/** The imports that the code needs, and no other, because an unused one is an error. */
function importsFor(code: string): string[] {
  const bare = code.replace(/\/\*\*[^]*?\*\//g, "")
  return [
    ...(/\bSnippet\b/.test(bare) ? ['import type { Snippet } from "svelte"', ""] : []),
    ...(/\bIconName\b/.test(bare) ? ['import type { IconName } from "../tokens/icons"', ""] : []),
  ]
}

export function lookOf(contract: Contract, tokens: Map<string, Token>): string {
  const code = [
    ...typesOf(contract),
    ...[defaultsOf(contract), motionOf(contract, tokens), numbersOf(contract)].filter(
      (one) => one !== undefined,
    ),
  ].join("\n\n")
  return [`// ${GENERATED_BY}`, "", ...importsFor(code), code, ""].join("\n")
}
