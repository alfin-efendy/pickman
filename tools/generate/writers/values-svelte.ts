// Writes the tokens as values for the Svelte package, beside the stylesheet of css.ts.
// The theme needs them in TypeScript: it works out a new accent from the page and the card, writes
// its variables into the head of a page that a server renders, and tells which colours are in force.

import { cssVariable, dartField } from "../names"
import type { Token } from "../tokens"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"
import { cssValue } from "./css"

export const PATH = "web/svelte/src/tokens/values.ts"

const quoted = (text: string) => JSON.stringify(text)

export function write(input: GenerateInput): GeneratedFile[] {
  const tokens = [...input.tokens.values()]
  const colors = tokens.filter((token) => token.group === "color")
  const motion = (kind: string) =>
    tokens.filter((token) => token.group === "motion" && token.path[1] === kind)

  const colorsIn = (mode: "light" | "dark") => [
    `  ${mode}: {`,
    // The names are those of the theme on every platform: primaryText, as in Dart.
    ...colors.map((token) => `    ${dartField(token.path)}: ${quoted(cssValue(token, mode))},`),
    "  },",
  ]

  const springs = new Map<string, Token[]>()
  for (const token of motion("spring")) {
    const name = token.path[2] as string
    springs.set(name, [...(springs.get(name) ?? []), token])
  }

  const lines = [
    `// ${GENERATED_BY}`,
    "",
    "/** Every colour of the kit in each mode, by its name in code. */",
    "export const colors = {",
    ...colorsIn("light"),
    ...colorsIn("dark"),
    "}",
    "",
    "/** The colours of one mode. An application may have replaced those of `primary`. */",
    "export type Colors = Readonly<Record<keyof typeof colors.light, string>>",
    "",
    "/** The CSS variables that are the same in light and in dark. */",
    "export const variables: Readonly<Record<string, string>> = {",
    ...tokens
      .filter((token) => token.group !== "color")
      .map((token) => `  ${quoted(cssVariable(token.path))}: ${quoted(cssValue(token, "light"))},`),
    "}",
    "",
    "/** The springs of the kit. `damping` is the coefficient. */",
    "export const springs = {",
    ...[...springs].map(
      ([name, parts]) =>
        `  ${name}: { ${parts.map((token) => `${token.path[3]}: ${token.light}`).join(", ")} },`,
    ),
    "} as const",
    "",
    "/** The curves of the kit, each as the four numbers of a cubic bezier. */",
    "export const curves = {",
    ...motion("curve").map((token) => `  ${token.path[2]}: [${(token.light as number[]).join(", ")}],`),
    "} as const",
    "",
    "/** The durations of the kit, in milliseconds. */",
    "export const durations = {",
    ...motion("duration").map((token) => `  ${token.path[2]}: ${token.light},`),
    "} as const",
    "",
  ]
  return [{ path: PATH, content: lines.join("\n") }]
}
