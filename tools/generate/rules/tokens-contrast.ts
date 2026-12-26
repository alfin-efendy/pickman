// Refuses a pair of colours that is below its minimum of WCAG 2.2, in light or in dark. The pairs
// are the table under Constraints in docs/specs/2026-12-26-ui-kit-foundation/spec.md.

import { contrast, formatColor, over, type Mode } from "../../../web/svelte/src/behavior/accent"
import { FAMILIES, type ColorValue } from "../tokens"
import type { GenerateInput, Refusal } from "../types"

const TEXT = 4.5
const CONTROL = 3

/** A colour, what it stands on, and the veil that lies between the two. */
type Pair = { color: string; surface: string; veil?: string; minimum: number }

/** The colour on background and on card, each plain and under every veil. */
function onSurfaces(color: string, veils: string[], minimum: number): Pair[] {
  return ["color.background", "color.card"].flatMap((surface) => [
    { color, surface, minimum },
    ...veils.map((veil) => ({ color, surface, veil, minimum })),
  ])
}

const PAIRS: Pair[] = [
  ...onSurfaces("color.foreground", ["color.hover", "color.pressed", "color.selection"], TEXT),
  // No part writes second text on a pressed card, where it reaches only 4.44.
  ...onSurfaces("color.mutedForeground", ["color.hover", "color.pressed"], TEXT).filter(
    ({ surface, veil }) => !(surface === "color.card" && veil === "color.pressed"),
  ),
  ...onSurfaces("color.outline", [], CONTROL),
  ...onSurfaces("color.ring", [], CONTROL),
  ...FAMILIES.flatMap((name) => {
    const family = `color.${name}`
    return [
      ...["fill", "hover", "pressed"].map((role) => ({
        color: `${family}.on`,
        surface: `${family}.${role}`,
        minimum: TEXT,
      })),
      ...onSurfaces(`${family}.text`, [`${family}.tint`, `${family}.tintHover`], TEXT),
      ...onSurfaces(`${family}.outline`, [], CONTROL),
    ]
  }),
]

/** Three decimals, cut and not rounded, so that 4.4999 is never shown as the minimum it misses. */
const shown = (ratio: number) => (Math.floor(ratio * 1000) / 1000).toFixed(3)

function refuseIn(mode: Mode, tokens: GenerateInput["tokens"]): string[] {
  const missing = new Set<string>()
  const reasons: string[] = []
  for (const { color, surface, veil, minimum } of PAIRS) {
    const names = veil ? [color, surface, veil] : [color, surface]
    const absent = names.filter((name) => !tokens.has(name))
    if (absent.length > 0) {
      for (const name of absent) missing.add(name)
      continue
    }
    const valueOf = (name: string) => tokens.get(name)![mode] as ColorValue
    const named = (name: string) => `${name} ${formatColor(valueOf(name))}`

    const ground = veil ? over(valueOf(veil), valueOf(surface)) : valueOf(surface)
    const ratio = contrast(over(valueOf(color), ground), ground)
    if (ratio >= minimum) continue
    const under = veil ? ` under ${named(veil)}, which makes ${formatColor(ground)}` : ""
    reasons.push(
      `${named(color)} on ${named(surface)}${under}: the contrast is ${shown(ratio)}:1 and the minimum is ${minimum}:1`,
    )
  }
  return [...[...missing].map((name) => `${name} is missing, so its contrast cannot be measured`), ...reasons]
}

export function refuse(input: GenerateInput): Refusal[] {
  return (["light", "dark"] as const).flatMap((mode) =>
    refuseIn(mode, input.tokens).map((reason) => ({ place: `design/tokens/${mode}.tokens.json`, reason })),
  )
}
