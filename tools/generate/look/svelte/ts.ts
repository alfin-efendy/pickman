// How the Svelte writer puts single things into TypeScript: a name, a literal, a comment.

import { componentNamed } from "../../../contracts/names"

export const capital = (name: string) => name.replace(/^./, (letter) => letter.toUpperCase())
export const small = (name: string) => name.replace(/^./, (letter) => letter.toLowerCase())
export const kebab = (name: string) => small(name).replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

/** `dropdown-menu`: the folder of a component, and its name in a class. */
export const fileOf = (component: string) => componentNamed(component)?.file ?? kebab(component)

/** `controlScale` for `control.scale`, or for words with spaces. */
export const camel = (words: string) =>
  small(
    words
      .split(/[^A-Za-z0-9]+/)
      .map(capital)
      .join(""),
  )

/** A value of JSON as TypeScript writes it: `{ duration: 160, curve: [0.4, 0, 0.2, 1] }`. */
export function literal(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(literal).join(", ")}]`
  if (typeof value !== "object" || value === null) return JSON.stringify(value)
  const fields = Object.entries(value).map(([name, one]) => `${name}: ${literal(one)}`)
  return fields.length === 0 ? "{}" : `{ ${fields.join(", ")} }`
}

/** The lines of a comment above a declaration, or none when there is nothing to say. */
export function doc(indent: string, ...about: (string | undefined)[]): string[] {
  const lines = about.flatMap((text) => text?.replaceAll("*/", "* /").split("\n") ?? [])
  if (lines.length <= 1) return lines.map((line) => `${indent}/** ${line} */`)
  return [`${indent}/**`, ...lines.map((line) => `${indent} * ${line}`.trimEnd()), `${indent} */`]
}
