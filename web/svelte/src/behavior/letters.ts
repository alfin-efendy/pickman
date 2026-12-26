// Comparing text: lower case, and without the accents of Latin letters.

import { LETTERS } from "./letters-table"

const BASES = new Map(
  LETTERS.flatMap(([base, letters]) => [...letters].map((letter): [string, string] => [letter, base])),
)

/** An accent that stands behind its letter, in a text that is already decomposed. */
const ACCENT = /[\u0300-\u036f]/

/** The text in lower case and without accents, as two texts are compared. */
export function fold(text: string): string {
  let folded = ""
  // Letter by letter, and the accent before the case: in a whole text, toLowerCase() makes two
  // characters of "İ" and turns the "Σ" at the end of a word into "ς", which Dart does not.
  for (const letter of text) {
    if (!ACCENT.test(letter)) folded += (BASES.get(letter) ?? letter).toLowerCase()
  }
  return folded
}
