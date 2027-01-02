// `every-option.svelte` of the gallery: each built component with every option of its contract. A
// component that does not take one of them does not pass the type check there.

import { componentNamed } from "../../../contracts/names"
import { sections } from "../../../contracts/sections"
import type { Contract, Option, Options } from "../../../contracts/types"
import { GENERATED_BY } from "../../types"
import { fileOf, small } from "./ts"
import { hasTwoForms, optionsHere, pieceOf, wayOf } from "./types"

/** What `toast({ … })` is called with a small letter: the function that an application calls. */
export const isCalled = (contract: Contract) => componentNamed(contract.name)?.called ?? false

/** A snippet of the section, for a content inside an entry. */
const insideOf = (contract: Contract) => `${small(contract.name)}Inside`

/** A name as a text of TypeScript. The schema lets only letters and digits into it, so nothing is escaped. */
const quoted = (name: string) => `"${name}"`

/** Some value of an option that is not its default, as an expression of TypeScript. */
function valueOf(name: string, option: Option, contract: Contract, several: boolean): string {
  switch (option.type) {
    case "boolean":
      return String(option.default !== true)
    case "string":
    case "target":
      return quoted(name)
    case "number":
      return "1"
    case "enum":
      return quoted(option.values!.findLast((value) => value !== option.default)!)
    case "icon":
      return '"check"'
    case "content":
      return insideOf(contract)
    case "entry":
      return several ? '["one"]' : '"one"'
    case "event":
      return "() => {}"
    case "group":
      return objectOf(option.fields!, contract)
    case "list": {
      // A list that borrows its kinds is a list inside itself.
      if (typeof option.entries !== "object") return "[]"
      const kinds = Object.entries(option.entries)
      const entries = kinds.map(([kind, fields]) =>
        objectOf(fields, contract, kinds.length > 1 ? [`kind: ${quoted(kind)}`] : []),
      )
      return `[${entries.join(", ")}]`
    }
  }
}

/** The type of the value that an event carries, so that a component cannot carry another one. */
const carried = (option: Option, several: boolean) =>
  option.type === "entry"
    ? several
      ? "string[]"
      : "string"
    : option.type === "enum"
      ? undefined
      : option.type

function handler(option: Option, several: boolean): string {
  const type = carried(option, several)
  return `(value${type ? `: ${type}` : ""}) => void value`
}

/** An object with every field, on one line. */
function objectOf(fields: Options, contract: Contract, before: string[] = []): string {
  const written = optionsHere(fields).flatMap(([name, option]) => [
    `${name}: ${valueOf(name, option, contract, false)}`,
    ...(option.event ? [`${option.event}: ${handler(option, false)}`] : []),
  ])
  const all = [...before, ...written]
  return all.length === 0 ? "{}" : `{ ${all.join(", ")} }`
}

/** Whether an entry or a group of a contract holds a content. */
const holdsContent = (options: Options): boolean =>
  optionsHere(options).some(([, { fields, entries }]) =>
    [...(fields ? [fields] : []), ...(typeof entries === "object" ? Object.values(entries) : [])].some(
      (inner) => optionsHere(inner).some(([, { type }]) => type === "content") || holdsContent(inner),
    ),
  )

const attribute = (name: string, value: string) =>
  value.startsWith('"') ? `${name}=${value}` : `${name}={${value}}`

/** One use of a component, with every option that `which` lets through. */
function useOf(
  contract: Contract,
  several: boolean,
  which: (name: string, option: Option) => boolean,
): string {
  const { name: component } = contract
  const options = optionsHere(contract.options).filter(([name, option]) => which(name, option))
  const attributes: string[] = []
  const inside: string[] = []
  for (const [name, option] of options) {
    const way = wayOf(contract, name)
    const value = valueOf(name, option, contract, several)
    if (way === "children") inside.push(name)
    else if (way === "piece") inside.push(`<${pieceOf(contract, name)}>${name}</${pieceOf(contract, name)}>`)
    else if (!option.event) attributes.push(attribute(name, value))
    // A value that the user changes can be bound, and tells of the change.
    else {
      attributes.push(`bind:${name}={() => ${value}, () => {}}`)
      attributes.push(attribute(option.event, handler(option, several)))
    }
  }
  for (const event of Object.keys(contract.events ?? {})) attributes.push(attribute(event, "() => {}"))

  // What stands between the tags comes first: it is the content that the component is about.
  const contents = [
    ...inside.filter((one) => !one.startsWith("<")),
    ...inside.filter((one) => one.startsWith("<")),
  ]
  const head = [`<${component}`, ...attributes.map((one) => `  ${one}`)]
  return contents.length === 0
    ? [...head, "/>"].join("\n")
    : [...head, ">", ...contents.map((one) => `  ${one}`), `</${component}>`].join("\n")
}

/** The line that gives a file the component, with the components for its contents. */
export function importOf(contract: Contract): string {
  const { name } = contract
  const pieces = optionsHere(contract.options)
    .filter(([option]) => wayOf(contract, option) === "piece")
    .map(([option]) => pieceOf(contract, option))
  const names = isCalled(contract) ? [small(name), `${name}er`] : [name, ...pieces]
  return `import { ${names.join(", ")} } from "@pickman/svelte/${fileOf(name)}"`
}

function importsOf(contract: Contract): string {
  const line = importOf(contract)
  if (!isCalled(contract)) return line
  const values = optionsHere(contract.options).map(
    ([option, one]) => `  ${option}: ${valueOf(option, one, contract, false)},`,
  )
  return [line, `${small(contract.name)}({`, ...values, "})"].join("\n")
}

function usesOf(contract: Contract): string {
  if (isCalled(contract)) return `<${contract.name}er />`
  const inside = holdsContent(contract.options) ? [`{#snippet ${insideOf(contract)}()}inside{/snippet}`] : []
  const uses = [useOf(contract, hasTwoForms(contract), () => true)]
  // The other form of a component whose value is a list while `multiple` is on.
  if (hasTwoForms(contract))
    uses.push(useOf(contract, false, (_, { type, required }) => type === "entry" || required === true))
  return [...inside, ...uses].join("\n")
}

export function everyOption(contracts: Contract[]): string {
  const indented = (text: string) => text.replace(/^(?=.)/gm, "  ")
  return [
    `<!-- ${GENERATED_BY} -->`,
    "",
    "<!--",
    "  Every option of every built component, each once. A component that leaves out an option of its",
    "  contract does not pass the type check here.",
    "-->",
    '<script lang="ts">',
    indented(sections("web", importsOf, { contracts })),
    "</script>",
    "",
    sections("web", usesOf, { contracts, comment: (words) => `<!-- ${words} -->` }),
    "",
  ].join("\n")
}
