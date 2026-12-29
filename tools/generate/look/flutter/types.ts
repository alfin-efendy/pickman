// The types that the options of a contract need in Dart: an enum for each choice, a class for each
// kind of entry and for each group. What an application writes starts with Pm.

import type { Contract, Option, Options } from "../../../contracts/types"
import { capital, doc, text } from "./dart"

/** Whether an option, a movement or a number is there on this platform. */
export const isHere = ({ only }: { only?: readonly string[] }) => only?.includes("flutter") ?? true

/** The options that this platform has, in the order of the contract. */
export const optionsHere = (options: Options): [string, Option][] =>
  Object.entries(options).filter(([, option]) => isHere(option))

export type Types = {
  contract: Contract
  /** The name of the enum or of the class of an option, by the option. */
  named: Map<Option, string>
  /** The name of the class of a kind of entry, by its fields. */
  kinds: Map<Options, string>
  /** What an entry of a list is: the class of its one kind, or the class above all of its kinds. */
  entries: Map<Option, string>
  /** Every name, in the order of the declarations. */
  names: string[]
  declarations: string[]
}

/** The list whose kinds a list has: itself, or the one it borrows them from. */
export const listOf = (option: Option, contract: Contract): Option =>
  typeof option.entries === "string" ? contract.options[option.entries]! : option

/** The kinds of a list, with their fields. */
export const kindsOfList = (option: Option, contract: Contract): [string, Options][] =>
  Object.entries(listOf(option, contract).entries as { [kind: string]: Options })

/** Whether the component has a second form, `multiple`, in which the chosen entry is a list. */
export const hasTwoForms = ({ options }: Contract) =>
  options["multiple"]?.type === "boolean" &&
  isHere(options["multiple"]) &&
  optionsHere(options).some(([, { type }]) => type === "entry")

/** An option that holds several contents has a plural name, such as `actions`. */
const isPlural = (name: string) => name.endsWith("s")

/** The type of a value of an option, without the question mark of one that may be missing. */
export function typeOf(name: string, option: Option, types: Types, several = false): string {
  switch (option.type) {
    case "boolean":
      return "bool"
    case "string":
      return "String"
    case "number":
      return "num"
    case "enum":
    case "group":
      return types.named.get(option)!
    case "icon":
      return "Widget"
    case "content":
      return isPlural(name) ? "List<Widget>" : "Widget"
    case "entry":
      return several ? "List<String>" : "String"
    case "list":
      return `List<${types.entries.get(listOf(option, types.contract))!}>`
    case "event":
      return "void Function()"
    case "target":
      return "FocusNode"
  }
}

/** The fixed value that an option has when nobody sets it, or nothing. */
export function defaultOf(option: Option, types: Types): string | undefined {
  const value = option.default
  if (value === undefined || value === null) return undefined
  if (option.type === "enum") return `${types.named.get(option)!}.${value}`
  return typeof value === "string" ? text(value) : String(value)
}

/** A class whose fields are those of an entry or of a group, each a named parameter. */
function classOf(head: string, name: string, about: string, fields: Options, types: Types): string {
  const parameters: string[] = []
  const members: string[] = []
  for (const [field, option] of optionsHere(fields)) {
    const always = option.required === true
    const fallback = defaultOf(option, types)
    const open = always || fallback !== undefined ? "" : "?"
    parameters.push(`${always ? "required " : ""}this.${field}${fallback && !always ? ` = ${fallback}` : ""}`)
    members.push("", ...doc("  ", option.about), `  final ${typeOf(field, option, types)}${open} ${field};`)
    if (!option.event) continue
    parameters.push(`this.${option.event}`)
    members.push("", `  final void Function(${typeOf(field, option, types)} value)? ${option.event};`)
  }
  const constructor =
    parameters.length === 0
      ? [`  const ${name}();`]
      : [`  const ${name}({`, ...parameters.map((parameter) => `    ${parameter},`), "  });"]
  return [...doc("", about), `${head} {`, ...constructor, ...members, "}"].join("\n")
}

export function typesOf(contract: Contract): Types {
  const types: Types = {
    contract,
    named: new Map(),
    kinds: new Map(),
    entries: new Map(),
    names: [],
    declarations: [],
  }
  const take = (name: string) => {
    if (types.names.includes(name))
      throw new Error(`the contract of ${contract.name}: two of its types in Dart would be called ${name}`)
    types.names.push(name)
    return name
  }

  // Names first, because an entry can hold a list of the kind it is itself.
  const later: (() => string)[] = []
  const visit = (options: Options, prefix: string) => {
    for (const [name, option] of optionsHere(options)) {
      if (option.type === "enum") {
        const type = take(prefix + capital(name))
        types.named.set(option, type)
        later.push(() =>
          [
            ...doc("", option.about),
            `enum ${type} {`,
            ...option.values!.map((value) => `  ${value},`),
            "}",
          ].join("\n"),
        )
      } else if (option.type === "group") {
        const type = take(prefix + capital(name))
        types.named.set(option, type)
        const about = option.about ?? `The \`${name}\` of ${contract.name}.`
        later.push(() => classOf(`class ${type}`, type, about, option.fields!, types))
        visit(option.fields!, type)
      } else if (option.type === "list" && typeof option.entries === "object") {
        const kinds = Object.entries(option.entries)
        const above = kinds.length > 1 ? take(`${prefix}Entry`) : undefined
        if (above)
          later.push(() =>
            [
              `/// An entry of \`${name}\`, of any kind.`,
              `sealed class ${above} {`,
              `  const ${above}();`,
              "}",
            ].join("\n"),
          )
        for (const [kind, fields] of kinds) {
          const type = take(prefix + capital(kind))
          types.kinds.set(fields, type)
          const head = `class ${type}${above ? ` extends ${above}` : ""}`
          const about = above ? `An entry of \`${name}\`, of the kind ${kind}.` : `An entry of \`${name}\`.`
          later.push(() => classOf(head, type, about, fields, types))
          visit(fields, type)
        }
        types.entries.set(option, above ?? types.kinds.get(kinds[0]![1])!)
      }
    }
  }
  visit(contract.options, `Pm${contract.name}`)
  types.declarations = later.map((declare) => declare())
  return types
}

/** The defaults of the options, so that a component writes none of them itself. */
export function defaultsOf(types: Types): string | undefined {
  const lines = optionsHere(types.contract.options).flatMap(([name, option]) => {
    const value = defaultOf(option, types)
    return value === undefined ? [] : [`  static const ${typeOf(name, option, types)} ${name} = ${value};`]
  })
  if (lines.length === 0) return undefined
  const { name } = types.contract
  return [
    `/// What the options of ${name} are when nobody sets them.`,
    `abstract final class ${name}Defaults {`,
    ...lines,
    "}",
  ].join("\n")
}
