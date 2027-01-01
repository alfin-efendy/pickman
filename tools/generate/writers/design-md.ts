// Writes the values of DESIGN.md: five groups of its front matter come from the tokens. The other
// two, motion and components, and the text below are written by hand and stay as they stand; the
// check in tools/check/checks/12-design-md.ts compares the two with the tokens.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { formatColor, type Mode } from "../../../web/svelte/src/behavior/accent"
import { FAMILIES, type ColorValue, type Token } from "../tokens"
import type { GenerateInput, GeneratedFile } from "../types"

export const PATH = "DESIGN.md"

/** A group of the front matter: names, each with a value as YAML writes it or with more names. */
export type Entries = { [name: string]: string | Entries }

const kebab = (step: string) => step.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

/**
 * The roles that DESIGN.md shows of a family, by the ending of their names there. primary is a
 * fill with text on it; the other three are a meaning, in text, lines and tints.
 */
const PRIMARY_ROLES = ["fill", "on", "hover", "pressed"]
const MEANING_ROLES = ["fill", "text", "outline", "tint"]

function roleName(family: string, role: string): string {
  if (role === "fill") return family
  return role === "on" ? `on-${family}` : `${family}-${role}`
}

function colors(tokens: Map<string, Token>, mode: Mode): Entries {
  const entries: Entries = {}
  const add = (name: string, token: Token | undefined) => {
    if (token) entries[name] = `"${formatColor(token[mode] as ColorValue)}"`
  }
  for (const token of tokens.values()) {
    if (token.group !== "color" || token.path.length !== 2 || token.name === "color.selection") continue
    // selection is derived, so it has no place in the token files. It is a veil and stands with them.
    if (token.name === "color.scrim") add("selection", tokens.get("color.selection"))
    add(kebab(token.path[1]!), token)
  }
  // Without a scrim to stand before, selection comes last. A name keeps its first place.
  add("selection", tokens.get("color.selection"))
  for (const family of FAMILIES)
    for (const role of family === "primary" ? PRIMARY_ROLES : MEANING_ROLES)
      add(roleName(family, role), tokens.get(`color.${family}.${role}`))
  return entries
}

const STYLE: Record<string, (value: Token["light"]) => [string, string]> = {
  family: (value) => ["fontFamily", (value as string[])[0]!],
  size: (value) => ["fontSize", `${String(value)}px`],
  weight: (value) => ["fontWeight", String(value)],
  line: (value) => ["lineHeight", `${String(value)}px`],
  tracking: (value) => ["letterSpacing", `${String(value)}em`],
}

function typography(tokens: Map<string, Token>): Entries {
  const styles = [...tokens.values()].filter(
    (token) => token.group === "text" && token.path[1] !== "family" && token.path[2] === "size",
  )
  return Object.fromEntries(
    styles.map(({ path }) => [
      kebab(path[1]!),
      Object.fromEntries(
        Object.entries(STYLE).map(([part, entry]) => entry(tokens.get(`text.${path[1]}.${part}`)!.light)),
      ),
    ]),
  )
}

/** A group whose tokens are lengths: `s4: 4px`. */
function lengths(tokens: Map<string, Token>, group: string): Entries {
  const found = [...tokens.values()].filter((token) => token.group === group)
  return Object.fromEntries(found.map((token) => [kebab(token.path[1]!), `${String(token.light)}px`]))
}

function springs(tokens: Map<string, Token>): Entries {
  const entries: Record<string, Entries> = {}
  for (const { path, light } of tokens.values()) {
    if (path[0] !== "motion" || path[1] !== "spring") continue
    const spring = (entries[kebab(path[2]!)] ??= {})
    spring[path[3]!] = String(light)
  }
  return entries
}

/** The five generated groups, as the front matter names them. */
export function groupsOf(tokens: Map<string, Token>): Record<string, Entries> {
  return {
    colors: { light: colors(tokens, "light"), dark: colors(tokens, "dark") },
    typography: typography(tokens),
    rounded: lengths(tokens, "radius"),
    spacing: lengths(tokens, "space"),
    springs: springs(tokens),
  }
}

function yaml(entries: Entries, indent: string): string {
  return Object.entries(entries)
    .map(([name, value]) =>
      typeof value === "string"
        ? `${indent}${name}: ${value}\n`
        : `${indent}${name}:\n${yaml(value, `${indent}  `)}`,
    )
    .join("")
}

/** The front matter of DESIGN.md, without its two lines of dashes, and everything after it. */
export function splitDesign(text: string): { front: string; rest: string } {
  const found = /^---\n([\s\S]*?\n)---\n/.exec(text)
  if (!found) throw new Error(`${PATH} does not open with a front matter between two lines of ---`)
  return { front: found[1]!, rest: text.slice(found[0].length) }
}

/** A key at the margin, which opens a group: no space, no comment and no item of a list. */
const KEY = /^(?![\s#]|-\s).*:(?:\s|$)/

/**
 * Puts a group in the place of the one that stands. A group reaches to the next key at the margin
 * or the end of the front matter, so blank lines and comments in it go with it. Those below its
 * last line stay: they may belong to the key that follows.
 */
function replaceGroup(front: string, group: string, entries: Entries): string {
  const lines = front.split(/(?<=\n)/)
  const start = lines.findIndex((line) => KEY.test(line) && line.startsWith(`${group}:`))
  if (start < 0) throw new Error(`the front matter of ${PATH} has no group ${group}`)
  const next = lines.findIndex((line, index) => index > start && KEY.test(line))
  let end = next < 0 ? lines.length : next
  while (/^(?:#|\s*$)/.test(lines[end - 1]!)) end--
  return [...lines.slice(0, start), `${group}:\n${yaml(entries, "  ")}`, ...lines.slice(end)].join("")
}

export function write(input: GenerateInput): GeneratedFile[] {
  const file = join(input.root, PATH)
  // The text of DESIGN.md is written by hand, so there is no file to make out of nothing. The
  // check names the file when it is missing.
  if (!existsSync(file)) return []

  const { front: written, rest } = splitDesign(readFileSync(file, "utf8"))
  let front = written
  for (const [group, entries] of Object.entries(groupsOf(input.tokens)))
    front = replaceGroup(front, group, entries)
  return [{ path: PATH, content: `---\n${front}---\n${rest}` }]
}
