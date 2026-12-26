// What the options of a contract give to the rest of it: the axes of its values, the kinds of
// entries in its lists, its events, and the values that a case or an example may set.

import { isObject, shown, type Path } from "./schema"
import type { Contract, Option, Options, Platform } from "./types"
import { AXES } from "./value"

export type Report = (path: Path, reason: string) => void

/** One kind of entry, with its own fields and those of the lists inside it. */
export type Kind = { name: string; fields: Map<string, Option[]> }

/** The kinds that a list writes out itself. One that borrows them from another list has none here. */
const ownKinds = (option: Option): [string, Options][] =>
  isObject(option.entries) ? Object.entries(option.entries as { [kind: string]: Options }) : []

function fieldsWithin(options: Options): Map<string, Option[]> {
  const fields = new Map<string, Option[]>()
  const add = (name: string, found: Option[]) => fields.set(name, [...(fields.get(name) ?? []), ...found])
  for (const [name, option] of Object.entries(options)) {
    add(name, [option])
    for (const [, inner] of ownKinds(option)) fieldsWithin(inner).forEach((found, field) => add(field, found))
  }
  return fields
}

/** Every kind of entry in the lists of a contract, also in the lists inside them. */
export const kindsOf = (options: Options): Kind[] =>
  Object.values(options).flatMap((option) =>
    ownKinds(option).flatMap(([name, fields]) => [
      { name, fields: fieldsWithin(fields) },
      ...kindsOf(fields),
    ]),
  )

/** The entries of the axis that an option is. */
const entriesOf = (option: Option): string[] =>
  option.type === "boolean"
    ? ["true", "false"]
    : option.type === "enum"
      ? (option.values ?? [])
      : ["set", "unset"]

/**
 * The axes that a map of this contract can run along, each with its entries. The schema cannot say
 * which part belongs to an entry of a list, so the fields of every kind count everywhere, until a
 * map along `entry` has chosen one.
 */
export function axesOf(contract: Contract, kinds: Kind[], builtIn = true): Map<string, readonly string[]> {
  const axes = new Map<string, readonly string[]>()
  const add = (name: string, entries: readonly string[]) =>
    axes.set(name, [...new Set([...(axes.get(name) ?? []), ...entries])])
  for (const [name, option] of Object.entries(contract.options)) add(name, entriesOf(option))
  for (const kind of kinds)
    kind.fields.forEach((options, name) => options.forEach((option) => add(name, entriesOf(option))))
  if (kinds.length > 0)
    add(
      "entry",
      kinds.map((kind) => kind.name),
    )
  if (builtIn) for (const [name, entries] of Object.entries(AXES)) add(name, entries)
  return axes
}

/** The events that some options bring: the ones of their values, and fields that are events. */
const eventsIn = (options: Options): string[] =>
  Object.entries(options).flatMap(([name, option]) => [
    ...(option.event ? [option.event] : []),
    ...(option.type === "event" ? [name] : []),
    ...(option.fields ? eventsIn(option.fields) : []),
  ])

/** The events of the component itself, and those that an entry of a list or a group carries. */
export function eventsOf(contract: Contract): { own: string[]; carried: string[] } {
  const fields = kindsOf(contract.options).flatMap((kind) =>
    [...kind.fields].flatMap(([name, options]) => options.flatMap((option) => eventsIn({ [name]: option }))),
  )
  const groups = Object.values(contract.options).flatMap((option) => eventsIn(option.fields ?? {}))
  return {
    own: [...new Set([...Object.keys(contract.events ?? {}), ...eventsIn(contract.options)])],
    carried: [...new Set([...fields, ...groups])],
  }
}

export const listed = (names: Iterable<string>): string => [...names].join(", ") || "none"

/** What a value of JSON has to be for an option, or nothing when it is that. */
function expectedFor(option: Option, value: unknown, options: Options): string | undefined {
  // null takes back what a step has set. An option that is required always has a value.
  if (value === null) return option.required === true ? "a value, because it is required" : undefined
  const isText = typeof value === "string"
  switch (option.type) {
    case "boolean":
      return typeof value === "boolean" ? undefined : "true or false"
    case "number":
      return typeof value === "number" ? undefined : "a number"
    case "enum":
      return isText && option.values?.includes(value) ? undefined : `one of ${listed(option.values ?? [])}`
    case "string":
    case "icon":
    case "target":
      return isText ? undefined : "a text"
    case "entry": {
      const several = options["multiple"]?.type === "boolean"
      const list = Array.isArray(value) && value.every((one) => typeof one === "string")
      return isText || (several && list) ? undefined : several ? "a text or a list of texts" : "a text"
    }
    case "list":
      return Array.isArray(value) ? undefined : "a list"
    case "group":
      return isObject(value) ? undefined : "an object"
    case "event":
      return "no value, because it is an event"
    case "content":
      return undefined
  }
}

/** Every option that a case, a step or an example sets, held against the contract. */
export function checkOptions(
  given: { [option: string]: unknown },
  contract: Contract,
  path: Path,
  platforms: readonly Platform[],
  report: Report,
): void {
  const walk = (values: { [name: string]: unknown }, options: Options, at: Path, what: string) => {
    for (const [name, value] of Object.entries(values)) {
      const here = [...at, name]
      const option = Object.hasOwn(options, name) ? options[name] : undefined
      if (!option) {
        report(here, `there is no ${what} ${name}; there are ${listed(Object.keys(options))}`)
        continue
      }
      const without = platforms.filter((platform) => option.only && !option.only.includes(platform))
      if (without.length > 0)
        report(here, `the ${what} ${name} does not exist on ${listed(without)}; name the others in only`)
      const expected = expectedFor(option, value, contract.options)
      if (expected) report(here, `${name} takes ${expected}, found ${shown(value)}`)
      else if (option.type === "group" && isObject(value)) walk(value, option.fields ?? {}, here, "field")
      else if (option.type === "list" && Array.isArray(value)) entries(value, option, here)
    }
  }
  const entries = (values: unknown[], option: Option, at: Path) => {
    const kinds = ownKinds(
      typeof option.entries === "string" ? (contract.options[option.entries] ?? option) : option,
    )
    values.forEach((value, index) => {
      const here = [...at, index]
      if (!isObject(value)) return report(here, `an entry is an object, found ${shown(value)}`)
      const { kind: name, ...fields } = value
      // A list with one kind of entry does not name it.
      const kind = kinds.length === 1 && name === undefined ? kinds[0] : kinds.find(([one]) => one === name)
      if (!kind) {
        const wanted = listed(kinds.map(([one]) => one))
        return report([...here, "kind"], `there is no kind ${shown(name ?? null)}; the kinds are ${wanted}`)
      }
      walk(fields, kind[1], here, "field")
    })
  }
  walk(given, contract.options, path, "option")
}
