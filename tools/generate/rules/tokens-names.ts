// Refuses a token whose name cannot be written on every platform, or that nobody put on the word
// list. That light and dark hold the same names is asked earlier, by readTokens() itself: without
// a value for both modes there is no token to ask a rule about.

import { RESERVED_WORDS, TOKEN_WORDS } from "../token-words"
import type { GenerateInput, Refusal } from "../types"

/** What is wrong with one step of a name, or undefined. The most telling reason alone. */
function fault(step: string): string | undefined {
  if (/^\d+$/.test(step)) return `"${step}" is only digits, and a name needs a letter in front of them`
  const languages = RESERVED_WORDS.filter(({ words }) => words.has(step)).map(({ language }) => language)
  if (languages.length > 0) return `"${step}" is a reserved word in ${languages.join(" and ")}`
  if (!TOKEN_WORDS.has(step))
    return `"${step}" is not on the word list for token names, tools/generate/token-words.ts`
  return undefined
}

export function refuse(input: GenerateInput): Refusal[] {
  const refusals: Refusal[] = []
  for (const token of input.tokens.values()) {
    const file = token.group === "color" ? "{light,dark}" : "base"
    for (const step of token.path) {
      const reason = fault(step)
      if (reason)
        refusals.push({ place: `design/tokens/${file}.tokens.json`, reason: `${token.name}: ${reason}` })
    }
  }
  return refusals
}
