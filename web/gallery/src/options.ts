// The options of a component as a case or an example writes them, made into what Svelte takes: with
// the functions that JSON cannot hold, each of which tells an event by its name in the contract.

import type { Contract, Option, Options } from "../../../tools/contracts/types"
import { mapOf } from "../../../tools/contracts/value"

/** The options of one component, as JSON holds them. */
export type Values = { [option: string]: unknown }

/** Is told an event of the component, and its value if it has one: `row/copy-path.onPress`. */
export type Emit = (event: string, ...value: unknown[]) => void

const isHere = ({ only }: Option) => only?.includes("web") ?? true
const optionsHere = (options: Options) => Object.entries(options).filter(([, option]) => isHere(option))

/** The options that the component changes itself. An application binds them. */
export const changing = ({ options }: Contract): string[] =>
  optionsHere(options).flatMap(([name, { event }]) => (event === undefined ? [] : [name]))

/** A text as the names of parts write it: `copy-path` for "Copy path". */
const slug = (text: unknown): string =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")

/** The part that stands for one entry, such as `row`: its role or its name comes from the entry. */
function partOfEntries({ access }: Contract, fields: Options): string | undefined {
  const parts = Object.entries(access.parts ?? {})
  const along = parts.find(([, { role }]) => mapOf(role)?.axis === "entry")
  return (along ?? parts.find(([, { name }]) => name !== undefined && Object.hasOwn(fields, name)))?.[0]
}

/** The kinds of entries in a list. One may name another list of the contract, whose kinds it shares. */
function kindsOf({ entries }: Option, contract: Contract): { [kind: string]: Options } {
  if (typeof entries !== "string") return entries ?? {}
  return kindsOf(contract.options[entries]!, contract)
}

/** The functions for the events of the component itself. */
export function handlersOf(contract: Contract, emit: Emit): Values {
  const events = [
    ...optionsHere(contract.options).flatMap(([, { event }]) => (event === undefined ? [] : [event])),
    ...Object.keys(contract.events ?? {}),
  ]
  return Object.fromEntries(events.map((event) => [event, (...value: unknown[]) => emit(event, ...value)]))
}

const isValues = (value: unknown): value is Values =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** The value of an option, with a function for each event that stands in one of its entries or fields. */
export function withEvents(contract: Contract, option: Option, value: unknown, emit: Emit): unknown {
  /** In a list with several kinds, and in what stands inside it, a row is named by its label. */
  function filled(option: Option, value: unknown, byLabel: boolean | undefined): unknown {
    if (option.type === "group" && isValues(value)) return fieldsOf(option.fields!, value, "", false)
    if (option.type !== "list" || !Array.isArray(value)) return value
    const kinds = kindsOf(option, contract)
    const isMenu = byLabel ?? Object.keys(kinds).length > 1
    return value.map((entry: Values) => {
      const fields = kinds[String(entry["kind"])] ?? Object.values(kinds)[0]!
      const part = partOfEntries(contract, fields)
      const named = isMenu || !("value" in fields) ? slug(entry["label"]) : String(entry["value"])
      return fieldsOf(fields, entry, part === undefined ? "" : `${part}/${named}`, isMenu)
    })
  }

  function fieldsOf(fields: Options, given: Values, part: string, byLabel: boolean): Values {
    const tell = (event: string, value: unknown[], where = part) =>
      emit(where === "" ? event : `${where}.${event}`, ...value)
    const made: Values = { ...given }
    for (const [name, field] of optionsHere(fields)) {
      if (field.type === "event") {
        made[name] = (...value: unknown[]) => tell(name, value)
        continue
      }
      if (name in given) made[name] = filled(field, given[name], byLabel)
      const { event } = field
      if (event === undefined) continue
      // The value of a group of rows is one of its rows, so that row carries the event.
      const rows = optionsHere(fields).find(
        ([, inner]) =>
          inner.type === "list" && Object.values(kindsOf(inner, contract)).some((one) => name in one),
      )?.[0]
      made[event] = (...value: unknown[]) => {
        const among = byLabel && rows !== undefined ? ((given[rows] ?? []) as Values[]) : []
        const row = among.find((one) => one[name] === value[0])
        tell(event, value, row ? `${part.split("/")[0]}/${slug(row["label"])}` : part)
      }
    }
    return made
  }

  return filled(option, value, undefined)
}
