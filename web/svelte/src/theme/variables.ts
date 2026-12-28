// What the theme writes into the head of the page: every token as a CSS variable, with the accent and
// the fonts of the application in place of the kit's own.

import { accentFamily, formatColor, parseColor, type Mode, type Rgb } from "../behavior/accent"
import { colors as ofTheKit, variables as inBothModes, type Colors } from "../tokens/values"
import { report } from "./report"

/** One colour for both modes, or one for each. A colour is written `#0285f7`, and is opaque. */
export type Primary = string | { light: string; dark: string }

/**
 * The families that replace Inter and JetBrains Mono, written as in CSS: `Verdana`, or
 * `'"Source Sans 3"'` for a name with a digit. The application loads them itself.
 */
export type Fonts = { sans?: string; mono?: string }

export type ColorsOfBothModes = { light: Colors; dark: Colors }

function readColor(written: unknown): Rgb | undefined {
  if (typeof written !== "string" || !written.startsWith("#")) return undefined
  try {
    const color = parseColor(written)
    return color.a === 255 ? color : undefined
  } catch {
    return undefined
  }
}

/** The colours of the kit in one mode, with those that follow the accent worked out from `fill`. */
function withAccent(fill: Rgb, mode: Mode, kit: Colors): Colors {
  const surfaces = { page: parseColor(kit.background), card: parseColor(kit.card) }
  const family = accentFamily(fill, surfaces, mode)
  return {
    ...kit,
    primaryFill: formatColor(family.fill),
    primaryOn: formatColor(family.on),
    primaryHover: formatColor(family.hover),
    primaryPressed: formatColor(family.pressed),
    primaryTint: formatColor(family.tint),
    primaryTintHover: formatColor(family.tintHover),
    primaryText: formatColor(family.text),
    primaryOutline: formatColor(family.outline),
    selection: formatColor({ ...family.fill, a: parseColor(kit.selection).a }),
  }
}

/**
 * The colours for each accent that one theme is given, one after the other. What is no accent leaves
 * the colours as they were before it. A test may give other colours than those of the kit.
 */
export function accents(
  kit: ColorsOfBothModes = ofTheKit,
): (primary: Primary | undefined) => ColorsOfBothModes {
  let last = kit
  return (primary) => {
    if (primary === undefined) return (last = kit)
    const pair = typeof primary === "string" ? { light: primary, dark: primary } : primary
    const light = readColor(pair?.light)
    const dark = readColor(pair?.dark)
    if (light && dark)
      return (last = {
        light: withAccent(light, "light", kit.light),
        dark: withAccent(dark, "dark", kit.dark),
      })
    report(
      "Theme",
      `\`primary\` is ${JSON.stringify(primary)}, and wants an opaque colour such as "#0285f7", or a pair of them. The last valid accent stays.`,
    )
    return last
  }
}

/** `primaryTintHover` is `--pm-color-primary-tint-hover`, by the rule of the generator. */
export const colorVariable = (name: string) =>
  `--pm-color-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`

/** Every variable with its value. A colour that differs between the modes is one `light-dark()`. */
export function variables(colors: ColorsOfBothModes, fonts: Fonts = {}): Record<string, string> {
  const written: Record<string, string> = {}
  for (const name of Object.keys(colors.light) as (keyof Colors)[]) {
    const { [name]: light } = colors.light
    const { [name]: dark } = colors.dark
    written[colorVariable(name)] = light === dark ? light : `light-dark(${light}, ${dark})`
  }

  // A family of the kit stands first in its list. What follows it catches a font that is not there.
  const replaced = new Map<string | undefined, string>()
  for (const kind of ["sans", "mono"] as const) {
    const list = inBothModes[`--pm-text-family-${kind}`]
    if (fonts[kind]) replaced.set(list, [fonts[kind], ...(list?.split(", ").slice(1) ?? [])].join(", "))
  }
  for (const [name, value] of Object.entries(inBothModes)) written[name] = replaced.get(value) ?? value
  return written
}

/** The element for the head of the page that gives `:root` these declarations. */
export function styleOfRoot(declarations: Record<string, string>): string {
  const written = Object.entries(declarations).map(([name, value]) => `${name}:${value}`)
  // Whatever stands in the name of a font, it cannot end this element.
  return `<style>:root{${written.join(";").replaceAll("<", "\\3c ")}}</style>`
}
