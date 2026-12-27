// The section on the options of a component: what it takes, the entries of its lists, and its events.

import { componentNamed } from "../../contracts/names"
import { fieldsOf } from "../../contracts/options"
import { platformsOf, type Contract, type Option, type Options } from "../../contracts/types"
import { modelOf, onEgui, pascal, snake } from "../look/egui/model"
import { hasTwoForms } from "../look/flutter/types"
import { contentsOf, notesOnContents } from "./contents"
import { and, blocks, bullets, code, or, platformsIn, prose, table } from "./text"

/** The kinds of entries that a list writes out itself. */
const kindsOf = ({ entries }: Option): [string, Options][] =>
  typeof entries === "object" ? Object.entries(entries) : []

function typeOf(option: Option): string {
  if (option.type === "enum") return or(option.values!.map(code))
  if (option.type === "group") return "group of fields"
  if (option.type === "target") return "control"
  if (option.type !== "list") return option.type
  return typeof option.entries === "string"
    ? `list, with the entries of ${code(option.entries)}`
    : "list of entries"
}

function defaultOf(option: Option): string {
  if (option.required === true) return "required"
  if (option.required === "outsideField") return "required, unless a Field gives it"
  if (option.default === undefined) return "none"
  return code(option.type === "string" ? JSON.stringify(option.default) : String(option.default))
}

const COLUMNS = ["Type", "Default", "Platforms", "Notes"]

/** One row for each option. Its first cell is the name. */
const rowsOf = (options: Options): string[][] =>
  Object.entries(options).map(([name, option]) => [
    code(name),
    typeOf(option),
    defaultOf(option),
    platformsIn(option.only),
    [prose(option.about), option.event && `A change fires ${code(option.event)}.`].filter(Boolean).join(" "),
  ])

/** The tables of the lists and groups in these options, each below its heading. */
function within(options: Options, around?: string): string[] {
  const place = (name: string) => code(name) + (around === undefined ? "" : ` in ${code(around)}`)
  return Object.entries(options).flatMap(([name, option]) => {
    if (option.fields)
      return [
        `### Fields of ${place(name)}`,
        table(["Field", ...COLUMNS], rowsOf(option.fields)),
        ...within(option.fields, name),
      ]
    const kinds = kindsOf(option)
    if (kinds.length === 0) return []
    const heading = `### Entries of ${place(name)}`
    if (kinds.length === 1) {
      const [, fields] = kinds[0]!
      return [heading, table(["Field", ...COLUMNS], rowsOf(fields)), ...within(fields, name)]
    }
    const none = ["no fields", ...COLUMNS.map(() => "")]
    const rows = kinds.flatMap(([kind, fields]) => {
      const own = rowsOf(fields)
      return (own.length > 0 ? own : [none]).map((row) => [code(kind), ...row])
    })
    return [
      heading,
      table(["Entry", "Field", ...COLUMNS], rows),
      ...kinds.flatMap(([kind, fields]) => within(fields, kind)),
    ]
  })
}

/** The events as Rust has them: in the answer, also those that an entry or a group carries elsewhere. */
function eventsInRust(contract: Contract): string[] {
  const events = platformsOf(contract).includes("egui") ? modelOf(contract).events : []
  if (events.length === 0) return []
  const methods = events.map(
    ({ method, name, ofEntry, group }) =>
      `${code(`${method}()`)} for ${code(name)}` +
      (ofEntry ? " of an entry" : group ? ` of ${code(group)}` : ""),
  )
  // Nobody shows a component that is called.
  const answer = componentNamed(contract.name)?.called
    ? `a ${code(`${contract.name}Answer`)}`
    : `the answer that ${code("show")} gives`
  const said = `In Rust, an event is a method of ${answer}: ${and(methods)}.`

  const ofEntry = events.some((event) => event.ofEntry)
  const groups = new Set(events.flatMap(({ group }) => (group ? [code(group)] : [])))
  const carriers = [...(ofEntry ? ["an entry"] : []), ...groups]
  if (carriers.length === 0) return [said]
  const which = ofEntry ? ", and the method of an entry says which one it was" : ""
  return [`${said} It is no field of ${or(carriers)} there${which}.`]
}

/** The languages in which `multiple` is no option but another way to make the component. */
function severalIn(contract: Contract): string[] {
  const { name } = contract
  const platforms = platformsOf(contract)
  const forms = [
    ...(platforms.includes("flutter") && hasTwoForms(contract) ? [["Dart", `Pm${name}.multiple(…)`]] : []),
    ...(platforms.includes("egui") && modelOf(contract).twoForms ? [["Rust", `${name}::multiple(…)`]] : []),
  ]
  if (forms.length === 0) return []
  const languages = and(forms.map(([language]) => language!))
  const ways = and(forms.map(([, way]) => code(way!)))
  return [`In ${languages}, ${code("multiple")} is no option but a form of its own: ${ways}.`]
}

/** What the reader cannot take from the tables: the same name in three languages, and some types. */
function notesOf(contract: Contract): string {
  const { name: component, options } = contract
  const every = [...Object.entries(options), ...fieldsOf(options)]
  const has = (type: Option["type"]) => every.some(([, option]) => option.type === type)
  const [choice, chosen] =
    Object.entries(options).find(([, { type, only }]) => type === "enum" && !only) ?? []
  // An event is no such name in Rust, but a method.
  const long = every.find(
    ([name, option]) => onEgui(option) && option.type !== "event" && snake(name) !== name,
  )?.[0]
  const notes: string[] = []

  if (long) notes.push(`Rust writes the names in snake case, such as ${code(snake(long))}.`)
  if (choice && chosen) {
    // Nobody writes the default, so another value shows more.
    const value = chosen.values!.find((one) => one !== chosen.default)!
    const type = component + pascal(choice)
    notes.push(
      `The value ${code(value)} of ${code(choice)} is ${code(`"${value}"`)} in Svelte, ` +
        `${code(`Pm${type}.${value}`)} in Dart and ${code(`${type}::${pascal(value)}`)} in Rust.`,
    )
  }
  notes.push(...eventsInRust(contract))
  if (every.some(([, option]) => option.event))
    notes.push(
      "The event of an option carries its new value. It fires when the component changes the option, " +
        "and not when the application sets it.",
    )
  if (has("icon"))
    notes.push(
      'An icon of the kit is `"eye"` in Svelte, `PmIcon(PmIcons.eye)` in Dart and `Icon::Eye` in Rust. ' +
        "An icon of the application is a snippet, a widget or a closure that draws.",
    )
  if (has("content")) notes.push("Content is what the application draws.")
  notes.push(...notesOnContents(contract), ...severalIn(contract))
  if (has("entry"))
    notes.push(
      `An option of the type entry holds the ${code("value")} of the chosen entry, or null when nothing is chosen.` +
        (options["multiple"]?.type === "boolean"
          ? ` While ${code("multiple")} is on, it holds a list of them.`
          : ""),
    )
  if (has("target"))
    notes.push(
      "A control is named by the id of its element in Svelte, its `FocusNode` in Dart and its `egui::Id` in Rust.",
    )
  return bullets(notes)
}

export function optionsOf(contract: Contract): string {
  const { options, events = {} } = contract
  const listed = Object.entries(events)
  const none = Object.keys(options).length === 0
  return blocks(
    none ? "It has no options." : table(["Option", ...COLUMNS], rowsOf(options)),
    notesOf(contract),
    contentsOf(contract),
    ...within(options),
    listed.length > 0 && "### Events",
    listed.length > 0 &&
      table(
        ["Event", "When it fires"],
        listed.map(([name, when]) => [code(name), prose(when)]),
      ),
  )
}
