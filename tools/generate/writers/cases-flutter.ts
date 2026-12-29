// What the Flutter gallery and the runner of its cases read on a device, where no folder design/ is: an
// unchanged copy of each contract in the assets, and the examples of each built component as Dart.

import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { componentNamed } from "../../contracts/names"
import { readDesign } from "../../contracts/read"
import { sections } from "../../contracts/sections"
import type { Contract } from "../../contracts/types"
import { text } from "../look/flutter/dart"
import { isHere, optionsHere } from "../look/flutter/types"
import { GENERATED_BY, type GenerateInput, type GeneratedFile } from "../types"

/** A value of JSON as Dart writes it. */
function literal(value: unknown): string {
  if (typeof value === "string") return text(value)
  if (Array.isArray(value)) return `[${value.map(literal).join(", ")}]`
  if (typeof value === "object" && value !== null)
    return `{${Object.entries(value)
      .map(([key, inner]) => `${text(key)}: ${literal(inner)}`)
      .join(", ")}}`
  return String(value)
}

const fileOf = ({ name }: Contract) => componentNamed(name)!.file

/** The option that each event changes, for whoever keeps the options as an application does. */
const changedBy = ({ options }: Contract) =>
  Object.fromEntries(optionsHere(options).flatMap(([name, { event }]) => (event ? [[event, name]] : [])))

export function write(input: GenerateInput): GeneratedFile[] {
  const design = join(input.root, "design")
  const { contracts, galleries, refusals } = readDesign(design, input.tokens)
  // The rule for the contracts has stopped the run before. This stands for a caller without it.
  if (refusals.length > 0)
    throw new Error(refusals.map(({ place, reason }) => `${place}: ${reason}`).join("\n"))

  const list = (render: (contract: Contract) => string) =>
    sections("flutter", render, { contracts, comment: (words) => `  // ${words}` })
  const examples = [
    `// ${GENERATED_BY}`,
    "",
    "/// The examples of design/gallery/ and the events that change an option, for each built component by",
    "/// the name of its files.",
    "library;",
    "",
    "/// The examples of each page, in their order. An example is what its file says.",
    "const Map<String, List<Map<String, Object?>>> componentExamples = {",
    list((contract) => {
      const here = (galleries.get(contract.name)?.examples ?? []).filter(isHere)
      return [`  ${text(fileOf(contract))}: [`, ...here.map((one) => `    ${literal(one)},`), "  ],"].join(
        "\n",
      )
    }),
    "};",
    "",
    "/// The option that each event changes: `onCheckedChange` changes `checked`.",
    "const Map<String, Map<String, String>> componentChanges = {",
    list((contract) => `  ${text(fileOf(contract))}: ${literal(changedBy(contract))},`),
    "};",
    "",
  ]
  return [
    ...readdirSync(join(design, "components"))
      .filter((file) => file.endsWith(".json"))
      .sort()
      .map((file) => ({
        path: `flutter/gallery/assets/contracts/${file}`,
        content: readFileSync(join(design, "components", file), "utf8"),
      })),
    { path: "flutter/gallery/lib/examples.g.dart", content: examples.join("\n") },
  ]
}
