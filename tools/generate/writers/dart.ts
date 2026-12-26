// Writes the tokens as Dart constants for the Flutter package.
// One class per group: PmColors holds light and dark, every other group holds base.

import { dartClass, dartField } from "../names"
import type { ColorValue, ShadowValue, Token } from "../tokens"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

export const PATH = "flutter/pickman/lib/src/tokens/tokens.dart"

const TYPES: Record<Token["type"], string> = {
  color: "Color",
  dimension: "double",
  number: "double",
  fontWeight: "int",
  fontFamily: "List<String>",
  duration: "Duration",
  cubicBezier: "PmCubic",
  shadow: "PmBoxShadow",
}

const double = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))
const pair = (value: number) => value.toString(16).toUpperCase().padStart(2, "0")
const color = (value: ColorValue) => `Color(0x${pair(value.a)}${pair(value.r)}${pair(value.g)}${pair(value.b)})`

function shadow(value: ShadowValue): string {
  return (
    `PmBoxShadow(color: ${color(value.color)}, offsetX: ${double(value.offsetX)}, ` +
    `offsetY: ${double(value.offsetY)}, blur: ${double(value.blur)}, spread: ${double(value.spread)})`
  )
}

function value(token: Token, mode: "light" | "dark"): string {
  const raw = token[mode]
  switch (token.type) {
    case "color":
      return color(raw as ColorValue)
    case "dimension":
    case "number":
      return double(raw as number)
    case "fontWeight":
      return String(raw as number)
    case "fontFamily":
      return `<String>[${(raw as string[]).map((name) => `'${name}'`).join(", ")}]`
    case "duration":
      return `Duration(milliseconds: ${raw as number})`
    case "cubicBezier":
      return `PmCubic(${(raw as number[]).map(double).join(", ")})`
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
    "import 'dart:ui';",
    "",
    "import 'value.dart';",
  ]

  for (const [group, tokens] of groups) {
    const name = dartClass(group)
    const modes: ("light" | "dark")[] = group === "color" ? ["light", "dark"] : ["light"]
    lines.push("", `/// The ${group} tokens. Read them from the theme, group by group.`, `class ${name} {`)
    lines.push(`  const ${name}({`)
    for (const token of tokens) lines.push(`    required this.${dartField(token.path)},`)
    lines.push("  });", "")
    for (const token of tokens) lines.push(`  final ${TYPES[token.type]} ${dartField(token.path)};`)
    for (const mode of modes) {
      const constant = group === "color" ? mode : "base"
      lines.push("", `  static const ${name} ${constant} = ${name}(`)
      for (const token of tokens) lines.push(`    ${dartField(token.path)}: ${value(token, mode)},`)
      lines.push("  );")
    }
    lines.push("}")
  }

  lines.push("")
  return [{ path: PATH, content: lines.join("\n") }]
}
