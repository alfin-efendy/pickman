// The tokens by their names in CSS, so that a new one reaches its page by itself.

import { colorVariable } from "../../svelte/src/theme/variables"
import { colors, variables } from "../../svelte/src/tokens/values"

export type Token = { name: string; value: string }

/** Every token of a group but the colours, such as `space` or `motion-duration`. */
export const tokensOf = (group: string): Token[] =>
  Object.entries(variables)
    .filter(([name]) => name.startsWith(`--pm-${group}-`))
    .map(([name, value]) => ({ name, value }))

export const colorTokens: string[] = Object.keys(colors.light).map(colorVariable)

/** What a page writes for a token: `--pm-space-s2` is `space-s2`. */
export const shortName = (token: string) => token.slice("--pm-".length)
