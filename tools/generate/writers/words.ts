// Writes the words of design/words.json as a list of each language. Every word is required, so an
// application that replaces the list and forgets one does not compile.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { rustField } from "../names"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

/** A text between double quotes, as TypeScript and Rust read it. */
const quoted = (text: string) => `"${text.replace(/["\\]/g, "\\$&")}"`
/** A text between single quotes, as Dart reads it. */
const single = (text: string) => `'${text.replace(/['\\$]/g, "\\$&")}'`

export function write(input: GenerateInput): GeneratedFile[] {
  const list = JSON.parse(readFileSync(join(input.root, "design", "words.json"), "utf8")) as Record<
    string,
    string
  >
  const words = Object.entries(list)
  const empty = words.filter(([, text]) => text === "").map(([key]) => key)
  if (empty.length > 0) throw new Error(`design/words.json: ${empty.join(", ")} says nothing`)
  if (!list["results"]?.includes("{count}"))
    throw new Error("design/words.json: results has no {count}, the place of the number")

  const about = "The words the kit itself shows or announces. A list of your own gives every one of them."
  const results = "`{count}` in `results` is the place of the number."

  const web = [
    `// ${GENERATED_BY}`,
    "",
    `/** ${about} ${results} */`,
    "export type Words = {",
    ...words.map(([key]) => `  ${key}: string`),
    "}",
    "",
    "/** The words in English. */",
    "export const defaultWords: Words = {",
    ...words.map(([key, text]) => `  ${key}: ${quoted(text)},`),
    "}",
    "",
  ]
  const dart = [
    `// ${GENERATED_BY}`,
    "",
    `/// ${about}`,
    `/// ${results}`,
    "class PmWords {",
    "  const PmWords({",
    ...words.map(([key]) => `    required this.${key},`),
    "  });",
    "",
    ...words.map(([key]) => `  final String ${key};`),
    "",
    "  /// The words in English.",
    "  static const PmWords english = PmWords(",
    ...words.map(([key, text]) => `    ${key}: ${single(text)},`),
    "  );",
    "}",
    "",
  ]
  const field = (key: string) => rustField(["words", key])
  const rust = [
    `// ${GENERATED_BY}`,
    "",
    `/// ${about}`,
    `/// ${results}`,
    "#[derive(Clone, Debug, Eq, PartialEq)]",
    "pub struct Words {",
    ...words.map(([key]) => `    pub ${field(key)}: String,`),
    "}",
    "",
    "impl Words {",
    "    /// The words in English.",
    "    #[must_use]",
    "    pub fn english() -> Self {",
    "        Self {",
    ...words.map(([key, text]) => `            ${field(key)}: ${quoted(text)}.to_owned(),`),
    "        }",
    "    }",
    "}",
    "",
  ]
  return [
    { path: "web/svelte/src/behavior/words.ts", content: web.join("\n") },
    { path: "flutter/pickman/lib/src/behavior/words.dart", content: dart.join("\n") },
    { path: "rust/crates/behavior/src/words/list.rs", content: rust.join("\n") },
  ]
}
