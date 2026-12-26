// Writes the tokens as Rust constants for the pickman-tokens crate.
// One struct per group: Colors holds LIGHT and DARK, every other group holds BASE.

import { rustField, rustType } from "../names"
import type { ColorValue, ShadowValue, Token } from "../tokens"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

export const PATH = "rust/crates/tokens/src/tokens.rs"

const TYPES: Record<Token["type"], string> = {
  color: "Color",
  dimension: "f32",
  number: "f32",
  fontWeight: "u16",
  fontFamily: "&'static [&'static str]",
  duration: "Duration",
  cubicBezier: "Cubic",
  shadow: "BoxShadow",
}

const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))
const pair = (value: number) => `0x${value.toString(16).padStart(2, "0")}`
const color = (value: ColorValue) =>
  `Color::new(${pair(value.r)}, ${pair(value.g)}, ${pair(value.b)}, ${pair(value.a)})`

function shadow(value: ShadowValue): string {
  return (
    `BoxShadow { color: ${color(value.color)}, offset_x: ${float(value.offsetX)}, ` +
    `offset_y: ${float(value.offsetY)}, blur: ${float(value.blur)}, spread: ${float(value.spread)} }`
  )
}

function value(token: Token, mode: "light" | "dark"): string {
  const raw = token[mode]
  switch (token.type) {
    case "color":
      return color(raw as ColorValue)
    case "dimension":
    case "number":
      return float(raw as number)
    case "fontWeight":
      return String(raw as number)
    case "fontFamily":
      return `&[${(raw as string[]).map((name) => `"${name}"`).join(", ")}]`
    case "duration":
      return `Duration::from_millis(${raw as number})`
    case "cubicBezier":
      return `Cubic::new(${(raw as number[]).map(float).join(", ")})`
    case "shadow":
      return shadow(raw as ShadowValue)
  }
}

export function write(input: GenerateInput): GeneratedFile[] {
  const groups = new Map<string, Token[]>()
  for (const token of input.tokens.values()) {
    const kept = groups.get(token.group) ?? []
    kept.push(token)
    groups.set(token.group, kept)
  }

  const lines = [
    `// ${GENERATED_BY}`,
    "",
    "use core::time::Duration;",
    "",
    "use crate::value::{BoxShadow, Color, Cubic};",
  ]

  for (const [group, tokens] of groups) {
    const name = rustType(group)
    const constants: [string, "light" | "dark"][] =
      group === "color" ? [["LIGHT", "light"], ["DARK", "dark"]] : [["BASE", "light"]]
    lines.push(
      "",
      `/// The ${group} tokens. Read them from the theme, group by group.`,
      "#[derive(Clone, Copy, Debug, PartialEq)]",
      `pub struct ${name} {`,
    )
    for (const token of tokens) lines.push(`    pub ${rustField(token.path)}: ${TYPES[token.type]},`)
    lines.push("}", "", `impl ${name} {`)
    constants.forEach(([constant, mode], index) => {
      if (index > 0) lines.push("")
      lines.push(`    pub const ${constant}: ${name} = ${name} {`)
      for (const token of tokens) lines.push(`        ${rustField(token.path)}: ${value(token, mode)},`)
      lines.push("    };")
    })
    lines.push("}")
  }

  lines.push("")
  return [{ path: PATH, content: lines.join("\n") }]
}
