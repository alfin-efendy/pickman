// The pages of the components in the egui gallery, from the examples in design/gallery/. The cases need
// no writer: their runner reads the contracts themselves.

import { join } from "node:path"

import { componentNamed } from "../../contracts/names"
import { readDesign } from "../../contracts/read"
import { sections } from "../../contracts/sections"
import type { Contract, Example, Gallery } from "../../contracts/types"
import { float, indent, onEgui, quoted } from "../look/egui/model"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

/** Options as Rust builds them. A value of JSON stands in them as `Into<Value>`. */
const optionsOf = (options: object): string =>
  Object.entries(options).reduce(
    (made, [name, value]) => `${made}.with(${quoted(name)}, ${literal(value)})`,
    "Options::default()",
  )

function literal(value: unknown): string {
  if (value === null) return "Value::Null"
  if (typeof value === "string") return quoted(value)
  if (typeof value === "number") return `Value::Number(${float(value)})`
  if (Array.isArray(value))
    return `Value::List(vec![${value.map((one) => `${literal(one)}.into()`).join(", ")}])`
  if (typeof value === "object") return optionsOf(value as object)
  return String(value)
}

/** One page. A person writes its first example, and the others are mounted with their options. */
function pageOf(contract: Contract, gallery: Gallery | undefined): string {
  const { file } = componentNamed(contract.name)!
  const draws = (example: Example, index: number) => {
    if (index === 0) return `crate::components::${file.replaceAll("-", "_")}::example::example`
    const { name, fixture, with: options = {} } = example
    const scene = fixture === undefined ? "None" : `Some(${quoted(fixture)})`
    return `|ui| mounted(ui, ${quoted(file)}, ${quoted(name)}, ${scene}, ${optionsOf(options)})`
  }
  const examples = (gallery?.examples ?? [])
    .filter(onEgui)
    .map(
      (example, index) =>
        `        Example { name: ${quoted(example.name)}, moves: ${example.moves ?? false}, draw: ${draws(example, index)} },`,
    )
  return indent([
    "Page {",
    `    name: ${quoted(file)},`,
    "    examples: &[",
    ...examples,
    "    ],",
    "},",
  ]).join("\n")
}

/** The list of the pages for the contracts that are built in egui. */
export function pagesOf(contracts: Contract[], galleries: Map<string, Gallery>): GeneratedFile {
  const list = sections("egui", (contract) => pageOf(contract, galleries.get(contract.name)), {
    contracts,
    comment: (words) => `    // ${words}`,
  })
  return {
    path: "rust/gallery/src/pages/components.rs",
    content: [
      `// ${GENERATED_BY}`,
      "",
      "//! One page for each built component, with the examples of its file in `design/gallery/`.",
      "",
      '#![allow(unused_imports, reason = "no example may need one of them")]',
      "",
      "use super::{Example, Page};",
      "use crate::mounted::mounted;",
      "use crate::options::{Options, Value};",
      "",
      "/// The page of each component, in the order of the names.",
      "pub static PAGES: &[Page] = &[",
      list,
      "];",
      "",
    ].join("\n"),
  }
}

export function write(input: GenerateInput): GeneratedFile[] {
  const { contracts, galleries, refusals } = readDesign(join(input.root, "design"), input.tokens)
  // The rule for the contracts has stopped the run before. This stands for a caller without it.
  if (refusals.length > 0)
    throw new Error(refusals.map(({ place, reason }) => `${place}: ${reason}`).join("\n"))
  return [pagesOf(contracts, galleries)]
}
