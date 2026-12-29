import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { LETTERS } from "../../../web/svelte/src/behavior/letters-table"

type Pair = [letter: string, base: string]

/** The pairs of a table in Dart or Rust, one on each line. */
const pairs = (path: string, line: RegExp) =>
  [...readFileSync(join(import.meta.dir, "..", "..", "..", path), "utf8").matchAll(line)].map(
    (found): Pair => [found[1]!, found[2]!],
  )

const TABLES = {
  TypeScript: LETTERS.flatMap(([base, letters]) => [...letters].map((letter): Pair => [letter, base])),
  Dart: pairs("flutter/pickman/lib/src/behavior/letters_table.dart", /^ {2}'(.)': '(.)',$/gmu),
  Rust: pairs("rust/crates/behavior/src/letters/table.rs", /^ {4}\('(.)', '(.)'\),$/gmu),
}

const range = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, at) => String.fromCodePoint(first + at))
const letters = [...range(0x00c0, 0x024f), ...range(0x1e00, 0x1eff)]

describe("the letter table", () => {
  for (const [language, table] of Object.entries(TABLES)) {
    test(`in ${language} holds what the decomposition of each letter says, and nothing else`, () => {
      const held = new Map(table)
      const wrong = letters.filter((letter) => {
        const [base, ...accents] = letter.normalize("NFD")
        return held.get(letter) !== (accents.length > 0 ? base : undefined)
      })
      expect(wrong).toEqual([])
      expect(held.size).toBe(table.length)
      expect(table.filter(([letter]) => !letters.includes(letter))).toEqual([])
    })
  }

  test("in Rust stands in the order of the letters, because fold searches it by halves", () => {
    const codes = TABLES.Rust.map(([letter]) => letter.codePointAt(0)!)
    expect(codes).not.toEqual([])
    expect(codes).toEqual([...codes].sort((a, b) => a - b))
  })

  test("needs no accent outside of U+0300 to U+036F, which fold drops", () => {
    const accents = letters.flatMap((letter) => [...letter.normalize("NFD")].slice(1))
    expect(accents.filter((accent) => !/^[\u0300-\u036f]$/.test(accent))).toEqual([])
  })
})
