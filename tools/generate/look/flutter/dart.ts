// How the Flutter writer puts single things into Dart: a name, a literal, a comment, a token.

import { componentNamed } from "../../../contracts/names"
import type { TokenReference } from "../../../contracts/types"
import { dartClass, dartField } from "../../names"

export const capital = (name: string) => name.replace(/^./, (letter) => letter.toUpperCase())
export const small = (name: string) => name.replace(/^./, (letter) => letter.toLowerCase())

/** `dropdown_menu`, the folder of a component. */
export const folderOf = (component: string) => componentNamed(component)!.file.replaceAll("-", "_")

/** `besideIt` for `beside-it`, or for words with spaces. */
export const camel = (words: string) =>
  small(
    words
      .split(/[^A-Za-z0-9]+/)
      .map(capital)
      .join(""),
  )

export const double = (value: number) => (Number.isInteger(value) ? `${value}.0` : String(value))
export const text = (value: string) => `'${value.replace(/['\\$]/g, "\\$&").replaceAll("\n", "\\n")}'`
export const milliseconds = (value: number) =>
  Number.isInteger(value)
    ? `Duration(milliseconds: ${value})`
    : `Duration(microseconds: ${Math.round(value * 1000)})`

/** The lines of a comment above a declaration, or none when there is nothing to say. */
export const doc = (indent: string, about: string | undefined): string[] =>
  about === undefined ? [] : about.split("\n").map((line) => `${indent}/// ${line}`.trimEnd())

/** `space.s4` for `{space.s4}`. */
export const tokenName = (reference: TokenReference | string) => reference.slice(1, -1)

/** The value of a token that no theme changes: `PmSpace.base.s4`. */
export function constantOf(reference: TokenReference | string): string {
  const path = tokenName(reference).split(".")
  return `${dartClass(path[0]!)}.base.${dartField(path)}`
}
