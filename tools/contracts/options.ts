// What the options of a contract give to the rest of it: the axes of its values, the kinds of
// entries in its lists, its events, and the values that a case or an example may set.

import { isObject, shown, type Path } from "./schema"
import { platformsOf, type Contract, type Option, type Options, type Platform } from "./types"
import { AXES } from "./value"

export type Report = (path: Path, reason: string) => void

/** One kind of entry in a list. */
export type Kind = {
  name: string
  own: Options
  /** Its own fields and those of the lists inside it. */
  fields: Map<string, Option[]>
  /** The fields of the entries around it, when its list stands inside another one. */
  around: Options[]
}

/** The kinds that a list writes out itself. One that borrows them from another list has none here. */
const ownKinds = (option: Option): [string, Options][] =>
  isObject(option.entries) ? Object.entries(option.entries as { [kind: string]: Options }) : []

/**
 * The kinds of a list, or of every list inside a group. With `lists`, the options of the contract,
 * also those that a list borrows.
 */
const kindsIn = (option: Option, lists: Options = {}): [string, Options][] => [
  ...ownKinds(typeof option.entries === "string" ? (lists[option.entries] ?? option) : option),
  ...Object.values(option.fields ?? {}).flatMap((field) => kindsIn(field, lists)),
]

function fieldsWithin(options: Options): Map<string, Option[]> {
  const fields = new Map<string, Option[]>()
  const add = (name: string, found: Option[]) => fields.set(name, [...(fields.get(name) ?? []), ...found])
  for (const [name, option] of Object.entries(options)) {
    add(name, [option])
    for (const [, inner] of kindsIn(option)) fieldsWithin(inner).forEach((found, field) => add(field, found))
  }
  return fields
}

/**
 * Every kind of entry in the lists of a contract, also in the lists inside them and in groups. A
 * list that borrows its kinds puts them into the entry around it as well.
 */
export function kindsOf(options: Options): Kind[] {
  const found = new Map<Options, Kind>()
  const visit = (within: Options, around: Options[]) => {
    for (const [name, own] of Object.values(within).flatMap((option) => kindsIn(option, options))) {
      const kind = found.get(own) ?? { name, own, fields: fieldsWithin(own), around: [] }
      kind.around = [...new Set([...kind.around, ...around])]
      found.set(own, kind)
      // A kind can stand in itself, as a submenu does.
      if (!around.includes(own)) visit(own, [own, ...around])
    }
  }
  visit(options, [])
  return [...found.values()]
}

/** Every field of the entries and the groups of a contract, wherever they stand. */
export const fieldsOf = (options: Options): [string, Option][] =>
  Object.values(options).flatMap((option) =>
    [...ownKinds(option).map(([, fields]) => fields), option.fields ?? {}].flatMap((fields) => [
      ...Object.entries(fields),
      ...fieldsOf(fields),
    ]),
  )

/** The entries of the axis that an option is. */
const entriesOf = (option: Option): string[] =>
  option.type === "boolean"
    ? ["true", "false"]
    : option.type === "enum"
      ? (option.values ?? [])
      : ["set", "unset"]

/** The entry of an axis while its option has no value or is not there. An enum then has none. */
const entryWithout = (option: Option): string | undefined =>
  option.type === "boolean" ? "false" : option.type === "enum" ? undefined : "unset"

/**
 * What an axis can be in a part that belongs to one kind of entry, or to none. Undefined stands for
 * an enum without a value: it need not have one, a platform does not have it, or the kind does not.
 */
export function entriesFor(
  axis: string,
  contract: Contract,
  kinds: Kind[],
  kind: Kind | undefined,
): (string | undefined)[] {
  const at = (options: Options) => (Object.hasOwn(options, axis) ? [options[axis]!] : [])
  const always = (option: Option) =>
    (option.required === true || option.default !== undefined) &&
    platformsOf(contract).every((platform) => option.only?.includes(platform) ?? true)
  const own = at(contract.options)
  const known = [...own, ...(kind ? [...(kind.fields.get(axis) ?? []), ...kind.around.flatMap(at)] : [])]
  const entries = known.flatMap((option) => [
    ...entriesOf(option),
    ...(always(option) ? [] : [entryWithout(option)]),
  ])
  if (own.length === 0 && !(kind && Object.hasOwn(kind.own, axis)))
    entries.push(...kinds.flatMap((other) => (other.fields.get(axis) ?? []).map(entryWithout)))
  return [...new Set(entries)]
}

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

type Expected = (value: unknown, option: Option, options: Options) => string | undefined

const isText = (value: unknown): value is string => typeof value === "string"
const text: Expected = (value) => (isText(value) ? undefined : "a text")

/** For each type of option, what a value that is not null has to be, or nothing when it is that. */
const EXPECTED: Record<Option["type"], Expected> = {
  boolean: (value) => (typeof value === "boolean" ? undefined : "true or false"),
  number: (value) => (typeof value === "number" ? undefined : "a number"),
  enum: (value, option) =>
    isText(value) && option.values?.includes(value) ? undefined : `one of ${listed(option.values ?? [])}`,
  string: text,
  icon: text,
  target: text,
  entry: (value, _, options) => {
    const several = options["multiple"]?.type === "boolean"
    const list = Array.isArray(value) && value.every(isText)
    return isText(value) || (several && list) ? undefined : several ? "a text or a list of texts" : "a text"
  },
  list: (value) => (Array.isArray(value) ? undefined : "a list"),
  group: (value) => (isObject(value) ? undefined : "an object"),
  event: () => "no value, because it is an event",
  content: () => undefined,
}

/** What a value of JSON has to be for an option, or nothing when it is that. */
function expectedFor(option: Option, value: unknown, options: Options): string | undefined {
  // null takes back what a step has set. An option that is required always has a value.
  if (value === null) return option.required === true ? "a value, because it is required" : undefined
  return EXPECTED[option.type](value, option, options)
}

/** Where a value stands: its contract, the platforms that read it, and who hears what is wrong. */
type Reading = { contract: Contract; platforms: readonly Platform[]; report: Report }

/** One value, held against its option, down to the fields of a group and of the entries of a list. */
function checkValue(
  name: string,
  option: Option,
  value: unknown,
  path: Path,
  reading: Reading,
  what = "option",
): void {
  const { contract, platforms, report } = reading
  const walk = (values: { [field: string]: unknown }, options: Options, at: Path) => {
    for (const [field, inner] of Object.entries(values)) {
      const here = [...at, field]
      if (Object.hasOwn(options, field)) checkValue(field, options[field]!, inner, here, reading, "field")
      else report(here, `there is no field ${field}; there are ${listed(Object.keys(options))}`)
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
      walk(fields, kind[1], here)
    })
  }

  const without = platforms.filter((platform) => option.only && !option.only.includes(platform))
  if (without.length > 0)
    report(path, `the ${what} ${name} does not exist on ${listed(without)}; name the others in only`)
  const expected = expectedFor(option, value, contract.options)
  if (expected) report(path, `${name} takes ${expected}, found ${shown(value)}`)
  else if (option.type === "group" && isObject(value)) walk(value, option.fields ?? {}, path)
  else if (option.type === "list" && Array.isArray(value)) entries(value, option, path)
}

/** Every option that a case, a step or an example sets, held against the contract. */
export function checkOptions(
  given: { [option: string]: unknown },
  contract: Contract,
  path: Path,
  platforms: readonly Platform[],
  report: Report,
): void {
  const { options } = contract
  for (const [name, value] of Object.entries(given)) {
    const here = [...path, name]
    if (Object.hasOwn(options, name))
      checkValue(name, options[name]!, value, here, { contract, platforms, report })
    else report(here, `there is no option ${name}; there are ${listed(Object.keys(options))}`)
  }
}

/**
 * A value that an option or a field has at some moment, instead of one that somebody sets. So null
 * is right only where it can be without a value. An option and several fields can share the name
 * that is meant; it is enough when one of them takes the value.
 */
export function checkHeld(
  value: unknown,
  meant: [name: string, option: Option][],
  path: Path,
  reading: Reading,
): void {
  const faults = meant.map(([name, option]) => {
    const found: Parameters<Report>[] = []
    const always = option.type === "boolean" || (option.default !== undefined && option.default !== null)
    if (value === null && always) found.push([path, `${name} always has a value, found null`])
    else checkValue(name, option, value, path, { ...reading, report: (...fault) => found.push(fault) })
    return found
  })
  if (faults.every((found) => found.length > 0)) faults[0]?.forEach((fault) => reading.report(...fault))
}
