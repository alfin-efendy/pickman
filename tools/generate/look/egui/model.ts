// What a contract becomes in Rust, before a line is written: the name and the type of each option,
// the types that its lists, groups and enums need, and what `new(…)` takes. The look, the mounts and
// the check of the options all read it, so the three can never disagree.

import type { Contract, Option, Options } from "../../../contracts/types"

export const pascal = (name: string): string => name.replace(/^./, (letter) => letter.toUpperCase())
export const snake = (name: string): string =>
  name.replace(/[A-Z]/g, (letter, at: number) => `${at > 0 ? "_" : ""}${letter.toLowerCase()}`)

/** Whether an option, a number or a movement stands on this platform. */
export const onEgui = (one: { only?: string[] }): boolean => one.only?.includes("egui") ?? true

export type EnumType = { name: string; values: string[]; default?: string }
export type Struct = {
  name: string
  fields: Field[]
  /** The fields that are events. They stand in the event type of the component. */
  events: string[]
}
/** The entries of a list. With one kind they are its struct, with several an enum of structs. */
export type Entries = {
  name: string
  single: boolean
  /** A kind of several without a field has no struct. */
  kinds: { kind: string; struct?: Struct }[]
}

export type RustType =
  | { is: "boolean" | "string" | "number" | "icon" | "content" | "entry" | "target" }
  | { is: "enum"; of: EnumType }
  | { is: "list"; of: Entries }
  | { is: "group"; of: Struct }

/** An option of a component, or a field of an entry or a group. */
export type Field = {
  /** As the contract writes it. */
  name: string
  /** In snake case. */
  rust: string
  option: Option
  type: RustType
}

export type Event = {
  /** As the contract writes it, such as `onPress`. */
  name: string
  /** The variant of the event type, such as `Press`. */
  variant: string
  /** The method of the answer, such as `pressed`. */
  method: string
  /** The value that it carries. */
  value?: RustType
  /** An entry of a list fires it, and it carries the part of that entry. */
  ofEntry: boolean
  /** The group that carries it. */
  group?: string
}

export type Model = {
  contract: Contract
  name: string
  /** The name of its module. */
  module: string
  fields: Field[]
  /** The options that `new(…)` takes, in its order. The value that changes stands last. */
  required: Field[]
  /** The value that changes and that `new(…)` takes as `&mut`. */
  value?: Field
  /** Every other value that changes. Each is a method that takes `&mut`. */
  further: Field[]
  /** The content that the closure of `show` draws. */
  inside?: Field
  /** Every other option. Each is a method. */
  methods: Field[]
  /** `value` is a list while the option `multiple` is on, so the component has two forms. */
  twoForms: boolean
  enums: EnumType[]
  structs: Struct[]
  /** Only those of several kinds: the entries of one kind are a struct. */
  entries: Entries[]
  events: Event[]
}

/** The content that a component is made for. It is the closure given to `show`. */
const INSIDE = ["content", "control", "input"]

/** The name of an event as a method of the answer: `onPress` is `pressed`. */
const METHODS: Record<string, string> = { Press: "pressed", Submit: "submitted" }

const variantOf = (event: string) => event.replace(/^on/, "")

function methodOf(event: string, before = ""): string {
  const word = variantOf(event)
  const said =
    METHODS[word] ?? (word.endsWith("Change") ? `${snake(word.slice(0, -6))}_changed` : snake(word))
  return before + said
}

export function modelOf(contract: Contract): Model {
  const { name } = contract
  const enums: EnumType[] = []
  const structs: Struct[] = []
  const lists: Entries[] = []
  const taken = new Set([name])
  const claim = (type: string): string => {
    if (taken.has(type)) throw new Error(`${name}: two things in its contract are called ${type} in Rust`)
    taken.add(type)
    return type
  }
  for (const own of ["Event", "Answer", "Value", "EntryKind"]) claim(name + own)

  const known = new Map<object, Entries>()
  const entriesOf = (entries: { [kind: string]: Options }, owner: string): Entries => {
    const found = known.get(entries)
    if (found) return found
    const kinds = Object.entries(entries)
    const single = kinds.length === 1
    const made: Entries = { name: single ? "" : claim(`${owner}Entry`), single, kinds: [] }
    // A kind can stand in itself, as a submenu does, so the list is known before its kinds are read.
    known.set(entries, made)
    for (const [kind, options] of kinds) {
      const bare = !single && Object.keys(options).length === 0
      made.kinds.push(bare ? { kind } : { kind, struct: structOf(options, owner + pascal(kind)) })
    }
    if (single) made.name = made.kinds[0]!.struct!.name
    else lists.push(made)
    return made
  }
  const structOf = (options: Options, type: string): Struct => {
    const made: Struct = { name: claim(type), fields: [], events: [] }
    structs.push(made)
    made.events = Object.entries(options)
      .filter(([, option]) => onEgui(option) && option.type === "event")
      .map(([event]) => event)
    made.fields = fieldsOf(options, type)
    return made
  }
  const typeOf = (field: string, option: Option, owner: string): RustType => {
    switch (option.type) {
      case "enum": {
        const type: EnumType = { name: claim(owner + pascal(field)), values: option.values ?? [] }
        if (typeof option.default === "string") type.default = option.default
        enums.push(type)
        return { is: "enum", of: type }
      }
      case "list": {
        const borrowed = typeof option.entries === "string" ? contract.options[option.entries] : option
        return { is: "list", of: entriesOf(borrowed?.entries as { [kind: string]: Options }, owner) }
      }
      case "group":
        return { is: "group", of: structOf(option.fields ?? {}, owner + pascal(field)) }
      case "event":
        throw new Error(`${name}: ${field} is an event, and only an entry or a group holds one`)
      default:
        return { is: option.type }
    }
  }
  const fieldsOf = (options: Options, owner: string): Field[] =>
    Object.entries(options)
      .filter(([, option]) => onEgui(option) && option.type !== "event")
      .map(([field, option]) => ({
        name: field,
        rust: snake(field),
        option,
        type: typeOf(field, option, owner),
      }))

  const fields = fieldsOf(contract.options, name)
  const changing = fields.filter(({ option }) => option.event !== undefined)
  const value = changing.find((field) => field.name !== "open")
  const contents = fields.filter(({ type }) => type.is === "content")
  const inside = INSIDE.map((one) => contents.find((field) => field.name === one)).find(Boolean)
  const inNew = (field: Field) =>
    field.option.required === true && field.option.event === undefined && field.type.is !== "content"
  const twoForms =
    value?.type.is === "entry" && fields.some((one) => one.name === "multiple" && one.type.is === "boolean")

  const required = fields.filter(inNew)
  const model: Model = {
    contract,
    name,
    module: snake(name),
    fields,
    required: value ? [...required, value] : required,
    ...(value && { value }),
    further: changing.filter((field) => field !== value),
    ...(inside && { inside }),
    methods: fields.filter(
      (field) =>
        !inNew(field) &&
        field.option.event === undefined &&
        field !== inside &&
        !(twoForms && field.name === "multiple"),
    ),
    twoForms,
    enums,
    structs,
    entries: lists,
    events: [],
  }
  model.events = eventsOf(model)
  return model
}

/** The events of a component: its values that change, those of its own, and those that parts carry. */
function eventsOf(model: Model): Event[] {
  const { contract, structs, value } = model
  const events: Event[] = []
  const add = (event: Event) => {
    const twin = events.find((one) => one.variant === event.variant)
    if (!twin) events.push(event)
    else if ((twin.value && rustType(twin.value)) !== (event.value && rustType(event.value)))
      throw new Error(`${model.name}: ${event.name} of two entries carries two kinds of value`)
  }
  for (const field of model.fields)
    if (field.option.event)
      add({
        name: field.option.event,
        variant: variantOf(field.option.event),
        method: field === value ? "changed" : `${field.rust}_changed`,
        value: field.type,
        ofEntry: false,
      })
  for (const event of Object.keys(contract.events ?? {}))
    add({ name: event, variant: variantOf(event), method: methodOf(event), ofEntry: false })

  const groups = new Map(
    model.fields.flatMap((field) =>
      field.type.is === "group" ? [[field.type.of, field.name] as const] : [],
    ),
  )
  for (const struct of structs) {
    const group = groups.get(struct)
    const before = group ?? "entry"
    const carry = (event: string, type?: RustType) =>
      add({
        name: event,
        variant: pascal(before) + variantOf(event),
        method: methodOf(event, `${snake(before)}_`),
        ...(type && { value: type }),
        ofEntry: group === undefined,
        ...(group && { group }),
      })
    struct.events.forEach((event) => carry(event))
    for (const field of struct.fields) if (field.option.event) carry(field.option.event, field.type)
  }
  return events
}

/** Every field of a component, its own options first, then those of its entries and its groups. */
export const everyField = (model: Model): Field[] => [
  ...model.fields,
  ...model.structs.flatMap((struct) => struct.fields),
]

/** The kinds of entries of a component, wherever their list stands. */
export function kindsIn(model: Model): string[] {
  const kinds = everyField(model).flatMap(({ type }) =>
    type.is === "list" ? type.of.kinds.map(({ kind }) => kind) : [],
  )
  return [...new Set(kinds)]
}

/** Whether a type is, or holds, one of these types, however deep. */
export function holds(
  type: RustType | Struct | Entries,
  wanted: RustType["is"][],
  seen: Set<object> = new Set(),
): boolean {
  if ("is" in type)
    return (
      wanted.includes(type.is) ||
      ((type.is === "list" || type.is === "group") && holds(type.of, wanted, seen))
    )
  if (seen.has(type)) return false
  seen.add(type)
  return "fields" in type
    ? type.fields.some((field) => holds(field.type, wanted, seen))
    : type.kinds.some(({ struct }) => struct !== undefined && holds(struct, wanted, seen))
}

/** Whether a type holds something that an application draws, and so lives only as long as that. */
export const borrows = (type: RustType | Struct | Entries): boolean => holds(type, ["icon", "content"])

/** The name of a struct or an enum of entries, with a lifetime when it needs one. */
export const named = (type: Struct | Entries, lifetime = "'a"): string =>
  type.name + (borrows(type) ? `<${lifetime}>` : "")

/** The type of a value in Rust, without the question whether it is there. */
export function rustType(type: RustType, lifetime = "'a"): string {
  switch (type.is) {
    case "boolean":
      return "bool"
    case "string":
      return "String"
    case "number":
      return "f32"
    case "entry":
      return "Option<String>"
    case "icon":
      return `IconOption<${lifetime}>`
    case "content":
      return `Content<${lifetime}>`
    case "target":
      return "egui::Id"
    case "enum":
      return type.of.name
    case "list":
      return `Vec<${named(type.of, lifetime)}>`
    case "group":
      return named(type.of, lifetime)
  }
}

/** Whether a field always has a value: it is required, or its type or its contract has one for it. */
export const always = ({ option, type }: Field): boolean =>
  (type.is !== "content" && option.required === true) ||
  type.is === "boolean" ||
  type.is === "list" ||
  type.is === "entry" ||
  (option.default !== undefined && option.default !== null)

export const float = (value: number): string => (Number.isInteger(value) ? `${value}.0` : String(value))

/** A text of Rust. */
export const quoted = (text: string): string => `"${text.replace(/["\\]/g, "\\$&")}"`

/** The value that a field has when nobody gives one. */
export function defaultOf(field: Field): string {
  const { type } = field
  const given = field.option.default
  switch (type.is) {
    case "boolean":
      return String(given === true)
    case "number":
      return always(field) ? float(typeof given === "number" ? given : 0) : "None"
    case "string":
      return typeof given === "string"
        ? given === ""
          ? "String::new()"
          : `${quoted(given)}.to_owned()`
        : "None"
    case "entry":
      return typeof given === "string" ? `Some(${quoted(given)}.to_owned())` : "None"
    case "list":
      return "Vec::new()"
    case "enum":
      return typeof given === "string" ? `${type.of.name}::${pascal(given)}` : "None"
    default:
      return "None"
  }
}

/** A sentence as documentation of what stands below it. */
export const doc = (text: string): string[] => [`/// ${text}`]

export const indent = (lines: string[]): string[] => lines.map((line) => (line === "" ? line : `    ${line}`))

/** Lines behind a word on the same line, and a sign behind them. */
export const behind = (before: string, [first, ...rest]: string[], after = ""): string[] => {
  const lines = [before + first, ...rest]
  return [...lines.slice(0, -1), lines.at(-1) + after]
}
