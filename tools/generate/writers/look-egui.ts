// Writes what the contracts give to egui: the look and the options of each built component, the lists
// of modules, and the functions with which the gallery mounts them.

import { join } from "node:path"

import { componentNamed } from "../../contracts/names"
import { readDesign } from "../../contracts/read"
import { sections } from "../../contracts/sections"
import { isBuilt, type Contract, type Gallery } from "../../contracts/types"
import { exportsOf, lookOf } from "../look/egui/look"
import { modelOf, type Model } from "../look/egui/model"
import { fixtureName, fixturesOf, listedOf, mountsOf, SHARED, usesOf } from "../look/egui/mounts"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

const WIDTH = 110

/** `use from::{…};`, in the lines that rustfmt would make of it. */
function useOf(from: string, names: string[], before = ""): string[] {
  const sorted = [...names].sort()
  if (sorted.length === 0) return []
  if (sorted.length === 1) return [`${before}use ${from}::${sorted[0]};`]
  const line = `${before}use ${from}::{${sorted.join(", ")}};`
  if (line.length <= WIDTH) return [line]
  const lines = ["   "]
  for (const name of sorted) {
    if (`${lines.at(-1)} ${name},`.length > WIDTH) lines.push("   ")
    lines[lines.length - 1] += ` ${name},`
  }
  return [`${before}use ${from}::{`, ...lines, "};"]
}

/** What an application takes from the module of a component. */
function exported(model: Model): string {
  const { name, module } = model
  const look = useOf(`${module}::look`, exportsOf(model), "pub ")
  // rustfmt puts one name before the module `look`, and several in brackets behind it.
  const own = componentNamed(name)?.called
    ? [...look, ...useOf(module, [name, `${name}er`, `${name}Handle`], "pub ")]
    : [...useOf(module, [name], "pub "), ...look]
  return [`mod ${module};`, ...own].join("\n")
}

/** Every file for the contracts that are built in egui, and the lists, which stand there without one too. */
export function filesOf(contracts: Contract[], galleries: Map<string, Gallery>): GeneratedFile[] {
  const models = new Map(
    contracts
      .filter((contract) => isBuilt(contract, "egui"))
      .map((contract) => [contract.name, modelOf(contract)]),
  )
  const list = (render: (model: Model) => string, indentation = "") =>
    sections("egui", (contract) => render(models.get(contract.name)!), {
      contracts,
      comment: (words) => `${indentation}// ${words}`,
    })
  const file = (path: string, about: string, ...content: string[]): GeneratedFile => ({
    path,
    content: [`// ${GENERATED_BY}`, "", `//! ${about}`, "", ...content, ""].join("\n"),
  })

  return [
    ...[...models.values()].map((model) => ({
      path: `rust/crates/egui/src/components/${model.module}/look.rs`,
      content: lookOf(model),
    })),
    file(
      "rust/crates/egui/src/components.rs",
      "The components of the kit that are built, one module each.",
      list(exported),
    ),
    file(
      "rust/crates/egui/tests/it/components.rs",
      "The tests of each built component with the harness, one file each beside this one.",
      list(({ module }) => `#[path = "${module}.rs"]\nmod ${module};`),
    ),
    file(
      "rust/gallery/src/mounts.rs",
      "Every built component, mounted from the options of a case. One that forgets an option of its\n//! contract does not compile here.",
      SHARED,
      "",
      "/// Every component that is built, in the order of the names.",
      "pub static COMPONENTS: &[Mounted] = &[",
      list((model) => listedOf(model, galleries.get(model.name)), "    "),
      "];",
      "",
      list((model) => [...useOf("pickman_egui", usesOf(model)), "", mountsOf(model)].join("\n")),
    ),
    file(
      "rust/gallery/src/components/mod.rs",
      "What a person writes for each built component: its first example, and one file for each fixture.",
      list((model) =>
        [
          `pub mod ${model.module} {`,
          "    pub mod example;",
          ...fixturesOf(model.contract, galleries.get(model.name)).map(
            (name) => `    pub mod ${fixtureName(name)};`,
          ),
          "}",
        ].join("\n"),
      ),
    ),
    file(
      "rust/gallery/tests/it/cases.rs",
      "The cases of each built component, one test each.",
      list(
        ({ module, name }) =>
          `#[test]\nfn ${module}() {\n    crate::run_cases("${componentNamed(name)!.file}");\n}`,
      ),
    ),
  ]
}

export function write(input: GenerateInput): GeneratedFile[] {
  const { contracts, galleries, refusals } = readDesign(join(input.root, "design"), input.tokens)
  // The rule for the contracts has stopped the run before. This stands for a caller without it.
  if (refusals.length > 0)
    throw new Error(refusals.map(({ place, reason }) => `${place}: ${reason}`).join("\n"))
  return filesOf(contracts, galleries)
}
