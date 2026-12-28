// Writes the tokens as CSS variables for the Svelte package.
// A colour that differs between the modes becomes one variable with light-dark().
// Text sizes, line heights and control heights are in rem; all other tokens are in px.

import { cssVariable } from "../names"
import { formatColor } from "../../../web/svelte/src/behavior/accent"
import type { ColorValue, ShadowValue, Token } from "../tokens"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

export const PATH = "web/svelte/src/tokens/tokens.css"

const REM = 16

const number = (value: number) => String(value)

/** Text sizes, line heights and control heights follow the user's text size. */
function inRem(token: Token): boolean {
  if (token.group === "control") return true
  return token.group === "text" && (token.path.at(-1) === "size" || token.path.at(-1) === "line")
}

const size = (value: number, rem: boolean) => (rem ? `${number(value / REM)}rem` : `${number(value)}px`)

function family(value: string[]): string {
  return value.map((name) => (name.includes(" ") ? `"${name}"` : name)).join(", ")
}

function shadow(value: ShadowValue): string {
  return [
    `${number(value.offsetX)}px`,
    `${number(value.offsetY)}px`,
    `${number(value.blur)}px`,
    `${number(value.spread)}px`,
    formatColor(value.color),
  ].join(" ")
}

/** The value of a token in one mode, as CSS writes it. */
export function cssValue(token: Token, mode: "light" | "dark"): string {
  const raw = token[mode]
  switch (token.type) {
    case "color":
      return formatColor(raw as ColorValue)
    case "dimension":
      return size(raw as number, inRem(token))
    case "duration":
      return `${number(raw as number)}ms`
    case "fontFamily":
      return family(raw as string[])
    case "cubicBezier":
      return `cubic-bezier(${(raw as number[]).map(number).join(", ")})`
    case "shadow":
      return shadow(raw as ShadowValue)
    case "fontWeight":
    case "number":
      return number(raw as number)
  }
}

export function write(input: GenerateInput): GeneratedFile[] {
  const lines = [`/* ${GENERATED_BY} */`, "", ":root {", "  color-scheme: light dark;"]
  let group = ""
  for (const token of input.tokens.values()) {
    if (token.group !== group) {
      group = token.group
      lines.push("", `  /* ${group} */`)
    }
    const light = cssValue(token, "light")
    const dark = cssValue(token, "dark")
    lines.push(`  ${cssVariable(token.path)}: ${light === dark ? light : `light-dark(${light}, ${dark})`};`)
  }
  lines.push("}", "")
  return [{ path: PATH, content: lines.join("\n") }]
}
