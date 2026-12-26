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

/**
 * What rustfmt would do with a struct literal, so that the generated file needs no formatting.
 * `max_width` is the one setting of rust/rustfmt.toml; `struct_lit_width` is rustfmt's default
 * heuristic, 18% of it, below which the body of a literal stays on its line.
 */
const MAX_WIDTH = 110
const STRUCT_LIT_WIDTH = Math.floor(MAX_WIDTH * 0.18)

/** `<prefix>Name { a: 1 }<suffix>` while rustfmt would keep it on one line, else nothing. */
function oneLine(prefix: string, name: string, fields: string[], suffix: string): string | undefined {
  const body = fields.join(", ")
  const line = `${prefix}${name} { ${body} }${suffix}`
  return body.length <= STRUCT_LIT_WIDTH && line.length <= MAX_WIDTH ? line : undefined
}

/** A struct literal over several lines: one field per line, each with its comma. */
function manyLines(prefix: string, name: string, fields: string[], suffix: string, indent: string): string[] {
  return [`${prefix}${name} {`, ...fields.map((field) => `${indent}    ${field},`), `${indent}}${suffix}`]
}

const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))
const pair = (value: number) => `0x${value.toString(16).padStart(2, "0")}`
const color = (value: ColorValue) =>
  `Color::new(${pair(value.r)}, ${pair(value.g)}, ${pair(value.b)}, ${pair(value.a)})`

const shadowFields = (value: ShadowValue) => [
  `color: ${color(value.color)}`,
  `offset_x: ${float(value.offsetX)}`,
  `offset_y: ${float(value.offsetY)}`,
  `blur: ${float(value.blur)}`,
  `spread: ${float(value.spread)}`,
]

/** The value of a token on one line. A shadow is longer than rustfmt allows; see fieldLines(). */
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
      return `BoxShadow { ${shadowFields(raw as ShadowValue).join(", ")} }`
  }
}

/** One field of a group's constant. A `BoxShadow` takes a nested literal of its own. */
function fieldLines(indent: string, field: string, token: Token, mode: "light" | "dark"): string[] {
  if (token.type !== "shadow") return [`${indent}${field}: ${value(token, mode)},`]
  const fields = shadowFields(token[mode] as ShadowValue)
  const prefix = `${indent}${field}: `
  const single = oneLine(prefix, "BoxShadow", fields, ",")
  return single ? [single] : manyLines(prefix, "BoxShadow", fields, ",", indent)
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
      group === "color"
        ? [
            ["LIGHT", "light"],
            ["DARK", "dark"],
          ]
        : [["BASE", "light"]]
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
      const prefix = `    pub const ${constant}: ${name} = `
      const fields = tokens.map((token) => `${rustField(token.path)}: ${value(token, mode)}`)
      const single = oneLine(prefix, name, fields, ";")
      if (single) {
        lines.push(single)
        return
      }
      lines.push(`${prefix}${name} {`)
      for (const token of tokens) lines.push(...fieldLines("        ", rustField(token.path), token, mode))
      lines.push("    };")
    })
    lines.push("}")
  }

  lines.push("")
  return [{ path: PATH, content: lines.join("\n") }]
}
