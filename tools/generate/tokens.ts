// Reads design/tokens/ and gives every token by its name, with its type and its value in
// light and in dark. The four families and selection are complete: the generator derives the
// other seven roles of primary, destructive, success and warning, and selection, from fill,
// with the accent rule in web/svelte/src/behavior/accent.ts.
//
// The files are DTCG 2025.10. A reference such as {text.family.sans} is read as its value.

import { readFileSync } from "node:fs"

import { accentFamily, alphaToByte, parseColor, type Rgb } from "../../web/svelte/src/behavior/accent"

export type TokenType =
  "color" | "dimension" | "fontFamily" | "fontWeight" | "number" | "duration" | "cubicBezier" | "shadow"

export type ColorValue = Rgb
export type ShadowValue = {
  color: ColorValue
  offsetX: number
  offsetY: number
  blur: number
  spread: number
}
export type TokenValue = ColorValue | ShadowValue | number | number[] | string[]

export type Token = {
  name: string
  path: string[]
  group: string
  type: TokenType
  light: TokenValue
  dark: TokenValue
  description?: string
}

export const DESIGN_ROOT = `${import.meta.dir}/../../design`

export const FAMILIES = ["primary", "destructive", "success", "warning"] as const
export const ROLES = ["fill", "on", "hover", "pressed", "tint", "tintHover", "text", "outline"] as const

/** The alpha of selection, from accent-rule.md: primary.fill at 0.25. */
const SELECTION_ALPHA = 0.25

type RawNode = Record<string, unknown>
type RawToken = { path: string[]; type: TokenType; value: unknown; description?: string }

function isNode(value: unknown): value is RawNode {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Every leaf of a DTCG tree, in the order of the file, with its inherited type. */
function flatten(node: RawNode, path: string[] = [], inherited?: string): RawToken[] {
  const type = (node.$type as string | undefined) ?? inherited
  if ("$value" in node) {
    if (!type) throw new Error(`the token ${path.join(".")} has no type`)
    return [
      {
        path,
        type: type as TokenType,
        value: node.$value,
        description: node.$description as string | undefined,
      },
    ]
  }
  const leaves: RawToken[] = []
  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith("$")) continue
    if (!isNode(child))
      throw new Error(`the entry ${[...path, key].join(".")} is neither a group nor a token`)
    leaves.push(...flatten(child, [...path, key], type))
  }
  return leaves
}

function lookUp(tree: RawNode, path: string[]): unknown {
  let node: unknown = tree
  for (const step of path) {
    if (!isNode(node)) return undefined
    node = node[step]
  }
  return isNode(node) && "$value" in node ? node.$value : undefined
}

/** `{text.family.sans}` becomes the value it points at. */
function resolve(value: unknown, tree: RawNode, seen: string[] = []): unknown {
  if (typeof value !== "string") return value
  const reference = /^\{([^}]+)\}$/.exec(value)
  if (!reference) return value
  const path = reference[1]!
  if (seen.includes(path)) throw new Error(`the reference {${path}} points at itself`)
  const found = lookUp(tree, path.split("."))
  if (found === undefined) throw new Error(`the reference {${path}} points at no token`)
  return resolve(found, tree, [...seen, path])
}

function asNumber(value: unknown, unit: string, where: string): number {
  if (typeof value === "number") return value
  if (isNode(value) && typeof value.value === "number") {
    if (value.unit !== unit) throw new Error(`${where} is in ${String(value.unit)}, not in ${unit}`)
    return value.value
  }
  throw new Error(`${where} is not a number`)
}

function asColor(value: unknown, where: string): ColorValue {
  if (!isNode(value)) throw new Error(`${where} is not a colour`)
  if (typeof value.hex !== "string") throw new Error(`${where} has no hex value`)
  const alpha = typeof value.alpha === "number" ? value.alpha : 1
  return { ...parseColor(value.hex), a: alphaToByte(alpha) }
}

function readValue(raw: RawToken, tree: RawNode): TokenValue {
  const where = raw.path.join(".")
  const value = resolve(raw.value, tree)
  switch (raw.type) {
    case "color":
      return asColor(value, where)
    case "dimension":
      return asNumber(value, "px", where)
    case "duration":
      return asNumber(value, "ms", where)
    case "fontWeight":
    case "number":
      if (typeof value !== "number") throw new Error(`${where} is not a number`)
      return value
    case "fontFamily":
      return typeof value === "string" ? [value] : (value as string[])
    case "cubicBezier": {
      const numbers = value as number[]
      if (!Array.isArray(numbers) || numbers.length !== 4) throw new Error(`${where} is not four numbers`)
      return numbers
    }
    case "shadow": {
      if (!isNode(value)) throw new Error(`${where} is not a shadow`)
      return {
        color: asColor(value.color, `${where}.color`),
        offsetX: asNumber(value.offsetX, "px", `${where}.offsetX`),
        offsetY: asNumber(value.offsetY, "px", `${where}.offsetY`),
        blur: asNumber(value.blur, "px", `${where}.blur`),
        spread: asNumber(value.spread, "px", `${where}.spread`),
      }
    }
  }
}

function load(path: string): RawNode {
  return JSON.parse(readFileSync(path, "utf8")) as RawNode
}

/** Every token by its name, for example `color.primary.text` or `space.s4`. */
export function readTokens(designRoot: string = DESIGN_ROOT): Map<string, Token> {
  const base = load(`${designRoot}/tokens/base.tokens.json`)
  const modes = {
    light: load(`${designRoot}/tokens/light.tokens.json`),
    dark: load(`${designRoot}/tokens/dark.tokens.json`),
  }

  const tokens = new Map<string, Token>()
  const add = (
    path: string[],
    type: TokenType,
    light: TokenValue,
    dark: TokenValue,
    description?: string,
  ) => {
    const name = path.join(".")
    if (tokens.has(name)) throw new Error(`the token ${name} stands twice`)
    const token: Token = { name, path, group: path[0]!, type, light, dark }
    if (description) token.description = description
    tokens.set(name, token)
  }

  // Colours: one file per mode, with the same names. The families grow to eight roles each.
  const colorsOf = (mode: "light" | "dark") => {
    const tree = { ...base, ...modes[mode] }
    const leaves = flatten(modes[mode])
    return new Map(
      leaves.map((leaf) => [leaf.path.join("."), { leaf, value: readValue(leaf, tree) as ColorValue }]),
    )
  }
  const colors = { light: colorsOf("light"), dark: colorsOf("dark") }

  const names = [...colors.light.keys()]
  const darkNames = [...colors.dark.keys()]
  const onlyIn = (a: string[], b: string[]) => a.filter((name) => !b.includes(name))
  if (onlyIn(names, darkNames).length > 0 || onlyIn(darkNames, names).length > 0) {
    throw new Error(
      `light and dark do not hold the same names: ${[...onlyIn(names, darkNames), ...onlyIn(darkNames, names)].join(", ")}`,
    )
  }

  const surfacesOf = (mode: "light" | "dark") => ({
    page: colors[mode].get("color.background")!.value,
    card: colors[mode].get("color.card")!.value,
  })
  const familyOf = (family: string, mode: "light" | "dark") =>
    accentFamily(colors[mode].get(`color.${family}.fill`)!.value, surfacesOf(mode), mode)

  for (const name of names) {
    const path = name.split(".")
    const family = FAMILIES.find((candidate) => path[1] === candidate)
    if (family) {
      if (path[2] !== "fill") throw new Error(`the family ${family} holds more than fill: ${name}`)
      const light = familyOf(family, "light")
      const dark = familyOf(family, "dark")
      for (const role of ROLES) add(["color", family, role], "color", light[role], dark[role])
      continue
    }
    const light = colors.light.get(name)!
    add(path, "color", light.value, colors.dark.get(name)!.value, light.leaf.description)
  }
  add(
    ["color", "selection"],
    "color",
    { ...colors.light.get("color.primary.fill")!.value, a: alphaToByte(SELECTION_ALPHA) },
    { ...colors.dark.get("color.primary.fill")!.value, a: alphaToByte(SELECTION_ALPHA) },
    "Text selection: primary.fill at alpha 0.25",
  )

  // Everything else is the same in light and in dark.
  for (const leaf of flatten(base)) {
    const value = readValue(leaf, base)
    add(leaf.path, leaf.type, value, value, leaf.description)
  }

  return tokens
}
