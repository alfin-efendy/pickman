// Writes the letters that carry an accent, each with the letter below it, for the comparison of
// texts. Dart and Rust cannot decompose a letter with their standard libraries, so the table is
// made here, and the web reads the same one. `normalize` knows the letters from the data of Unicode
// (https://www.unicode.org), of which no file stands here.

import { GENERATED_BY, type GeneratedFile } from "../types"

/** The ranges of components.md, in "Comparing text". */
const RANGES = [
  [0x00c0, 0x024f],
  [0x1e00, 0x1eff],
] as const

/** Each letter with an accent and what stays without it, in the order of the letters. */
function decomposed(): [letter: string, base: string][] {
  const found: [string, string][] = []
  for (const [first, last] of RANGES) {
    for (let code = first; code <= last; code++) {
      const letter = String.fromCodePoint(code)
      const base = letter.normalize("NFD").replace(/\p{M}/gu, "")
      if (base !== letter) found.push([letter, base])
    }
  }
  return found
}

export function write(): GeneratedFile[] {
  const pairs = decomposed()
  const bases = new Map<string, string>()
  for (const [letter, base] of pairs) bases.set(base, (bases.get(base) ?? "") + letter)

  const web = [
    `// ${GENERATED_BY}`,
    "",
    "/** Each letter, and the letters that are the same without their accents. */",
    "export const LETTERS: readonly (readonly [base: string, letters: string])[] = [",
    ...[...bases].map(([base, letters]) => `  ["${base}", "${letters}"],`),
    "]",
    "",
  ]
  const dart = [
    `// ${GENERATED_BY}`,
    "",
    "/// Each letter that carries an accent, and the letter without it.",
    "const Map<String, String> letters = {",
    ...pairs.map(([letter, base]) => `  '${letter}': '${base}',`),
    "};",
    "",
  ]
  const rust = [
    `// ${GENERATED_BY}`,
    "",
    "/// Each letter that carries an accent, and the letter without it, in the order of the letters.",
    "#[rustfmt::skip]",
    `pub(super) const LETTERS: [(char, char); ${pairs.length}] = [`,
    ...pairs.map(([letter, base]) => `    ('${letter}', '${base}'),`),
    "];",
    "",
  ]
  return [
    { path: "web/svelte/src/behavior/letters-table.ts", content: web.join("\n") },
    { path: "flutter/pickman/lib/src/behavior/letters_table.dart", content: dart.join("\n") },
    { path: "rust/crates/behavior/src/letters/table.rs", content: rust.join("\n") },
  ]
}
