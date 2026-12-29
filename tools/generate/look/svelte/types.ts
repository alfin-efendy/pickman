// The options of a contract as types: `ButtonOptions`, a type for each choice, and one for each kind
// of entry and for each group. How Svelte takes a content is settled here too, after section 9 of
// components.md.

import type { Contract, Option, Options } from "../../../contracts/types"
import { capital, doc, literal, small } from "./ts"

/** Whether an option, a movement or a number is there on this platform. */
export const isHere = ({ only }: { only?: readonly string[] }) => only?.includes("web") ?? true

/** The options that this platform has, in the order of the contract. */
export const optionsHere = (options: Options): [string, Option][] =>
  Object.entries(options).filter(([, option]) => isHere(option))

/** The content that a component is about. It stands between its tags. */
const MAIN = ["content", "control", "input"]

/** Texts that are components of their own, because the example in section 9 writes them so. */
const TEXT_PIECES: Record<string, string[]> = { Dialog: ["title", "description"] }

/** How an option reaches its component: as a property, between its tags, or as a component of its own. */
export function wayOf(contract: Contract, name: string): "property" | "children" | "piece" {
  if (TEXT_PIECES[contract.name]?.includes(name)) return "piece"
  if (contract.options[name]!.type !== "content") return "property"
  // Beside a trigger, the content needs a name of its own: `<DialogContent>`.
  return MAIN.includes(name) && contract.options["trigger"]?.type !== "content" ? "children" : "piece"
}

/** `DialogTitle`: the component for one content of another. */
export const pieceOf = (contract: Contract, name: string) => contract.name + capital(name)

/** Whether the chosen entry is a list while the option `multiple` is on. */
export const hasTwoForms = ({ options }: Contract) =>
  options["multiple"]?.type === "boolean" &&
  isHere(options["multiple"]) &&
  optionsHere(options).some(([, { type }]) => type === "entry")

type Field = { name: string; type: string; needed?: boolean; about: (string | undefined)[] }

const write = (indent: string, { name, type, needed, about }: Field): string[] => [
  ...doc(indent, ...about),
  `${indent}${name}${needed ? "" : "?"}: ${needed || type === "never" ? type : `${type} | undefined`}`,
]

/** The types of the options, one after another, with the defaults of an entry or a group below its type. */
export function typesOf(contract: Contract): string[] {
  const names = new Set<string>()
  const take = (name: string) => {
    if (names.has(name))
      throw new Error(`the contract of ${contract.name}: two of its types would be called ${name}`)
    names.add(name)
    return name
  }
  const whole = take(`${contract.name}Options`)

  /** What a choice, a group or an entry of a list is called. */
  const named = new Map<Option, string>()

  const typeOf = (option: Option, several = false): string => {
    switch (option.type) {
      case "boolean":
      case "string":
      case "number":
        return option.type
      case "enum":
      case "group":
        return named.get(option)!
      case "icon":
        return "IconName | Snippet"
      case "content":
        return "Snippet"
      case "entry":
        return several ? "string[]" : "string | null"
      case "list": {
        const list = typeof option.entries === "string" ? contract.options[option.entries]! : option
        return `${named.get(list)!}[]`
      }
      case "event":
        return "(() => void)"
      case "target":
        return "string"
    }
  }

  /** An option, with the event that belongs to it. */
  function fieldsOf(name: string, option: Option, several = false): Field[] {
    const type = typeOf(option, several)
    const fallback =
      option.default === undefined || several ? undefined : `@default ${literal(option.default)}`
    const field = { name, type, needed: option.required === true, about: [option.about, fallback] }
    if (!option.event) return [field]
    // Nobody can take a choice back, so the event of a choice always carries one.
    const given = option.type === "entry" && !several ? "string" : type
    const about = [`Fires with the new ${name} when the user changes it.`]
    return [field, { name: option.event, type: `((value: ${given}) => void)`, about }]
  }

  const fieldsWithin = (options: Options) =>
    optionsHere(options)
      .flatMap(([name, option]) => fieldsOf(name, option))
      .flatMap((field) => write("  ", field))

  // Names first, because an entry can hold a list of the kind it is itself.
  const later: (() => string[])[] = []
  const visit = (options: Options, prefix: string) => {
    for (const [name, option] of optionsHere(options)) {
      if (option.type === "enum") {
        const type = take(prefix + capital(name))
        named.set(option, type)
        const values = option.values!.map((value) => literal(value)).join(" | ")
        later.push(() => [...doc("", option.about), `export type ${type} = ${values}`])
      } else if (option.type === "group") {
        const type = take(prefix + capital(name))
        named.set(option, type)
        const about = option.about ?? `The \`${name}\` of ${contract.name}.`
        later.push(() => [
          ...doc("", about),
          `export type ${type} = {`,
          ...fieldsWithin(option.fields!),
          "}",
          ...defaultsBelow(type, option.fields!),
        ])
        visit(option.fields!, type)
      } else if (option.type === "list" && typeof option.entries === "object") {
        const kinds = Object.entries(option.entries).map(([kind, fields]) => ({
          kind,
          fields,
          type: take(prefix + capital(kind)),
        }))
        const several = kinds.length > 1
        for (const { kind, fields, type } of kinds) {
          later.push(() => [
            ...doc("", `An entry of \`${name}\`${several ? `, of the kind ${kind}` : ""}.`),
            `export type ${type} = {`,
            ...(several ? [`  kind: ${literal(kind)}`] : []),
            ...fieldsWithin(fields),
            "}",
            ...defaultsBelow(type, fields),
          ])
          visit(fields, type)
        }
        const above = several ? take(`${prefix}Entry`) : kinds[0]!.type
        named.set(option, above)
        if (several)
          later.push(() => [
            ...doc("", `An entry of \`${name}\`, of any kind.`),
            `export type ${above} = ${kinds.map(({ type }) => type).join(" | ")}`,
          ])
      }
    }
  }
  visit(contract.options, contract.name)

  // What depends on `multiple` stands in two forms beside the rest.
  const here = optionsHere(contract.options)
  const twoForms = hasTwoForms(contract)
  const inForm = ([name, option]: [string, Option]) =>
    twoForms && (name === "multiple" || option.type === "entry")
  const formOf = (several: boolean) =>
    here
      .filter(inForm)
      .flatMap(([name, option]): Field[] =>
        name === "multiple"
          ? [{ name, type: String(several), needed: several, about: [option.about] }]
          : fieldsOf(name, option, several),
      )
      .flatMap((field) => write("      ", field))

  const own = here
    .filter((entry) => !inForm(entry))
    .flatMap(([name, option]): Field[] => {
      const way = wayOf(contract, name)
      if (way === "property") return fieldsOf(name, option)
      if (way === "piece")
        return [{ name, type: "never", about: [option.about, `Given as \`<${pieceOf(contract, name)}>\`.`] }]
      const needed = option.required === true
      return [{ name: "children", type: "Snippet", needed, about: [option.about ?? `The ${name}.`] }]
    })
  if (
    here.some(([name]) => wayOf(contract, name) === "piece") &&
    !own.some(({ name }) => name === "children")
  )
    own.push({ name: "children", type: "Snippet", about: ["The components of its contents."] })
  const events = Object.entries(contract.events ?? {}).map(([name, about]): Field => ({
    name,
    type: "(() => void)",
    about: [about],
  }))
  later.push(() => [
    ...doc("", `The options of ${contract.name}. ${contract.use}`),
    `export type ${whole} = {`,
    ...[...own, ...events].flatMap((field) => write("  ", field)),
    ...(twoForms ? ["} & (", "  | {", ...formOf(false), "    }", "  | {", ...formOf(true), "    }"] : []),
    twoForms ? ")" : "}",
  ])
  return later.map((declaration) => declaration().join("\n"))
}

/** The defaults of these options as a declaration, or no line when none of them has one. */
function defaultsNamed(name: string, about: string, options: Options): string[] {
  const lines = optionsHere(options).flatMap(([option, { default: value }]) =>
    value === undefined ? [] : [`  ${option}: ${literal(value)},`],
  )
  if (lines.length === 0) return []
  return [...doc("", about), `export const ${small(name)}Defaults = {`, ...lines, "} as const"]
}

/** The defaults of the options, so that a component writes none of them itself. */
export function defaultsOf({ name, options }: Contract): string | undefined {
  const lines = defaultsNamed(name, `What the options of ${name} are when nobody sets them.`, options)
  return lines.length === 0 ? undefined : lines.join("\n")
}

/** The defaults of an entry or a group, to stand below its type. */
function defaultsBelow(type: string, fields: Options): string[] {
  const lines = defaultsNamed(type, `What the fields of ${type} are when nobody sets them.`, fields)
  return lines.length === 0 ? [] : ["", ...lines]
}
