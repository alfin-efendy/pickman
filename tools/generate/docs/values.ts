// A value of a contract in words: what stands at its ends, and when each of them holds.

import { fieldsOf } from "../../contracts/options"
import type { AxisMap, Contract, Part, ValueProperty } from "../../contracts/types"
import { branches, type End } from "../../contracts/value"
import { code } from "./text"

const DEVICES: Record<string, string> = { pointer: "web and egui", touch: "Flutter" }

/**
 * Whether an entry says if the option of its axis is there: `set` or `unset`. These two can also be the
 * values of an enum.
 */
export const saysWhetherThere = (axis: string, entry: string, { options }: Contract): boolean =>
  (entry === "set" || entry === "unset") &&
  ![...Object.entries(options), ...fieldsOf(options)].some(
    ([name, { values = [] }]) => name === axis && values.includes(entry),
  )

/** When a branch holds. It is empty for `rest`, which holds when nothing else does. */
function whenOf({ axis, entry }: { axis: string; entry: string }, contract: Contract): string {
  if (axis === "state" || axis === "choice") return entry === "rest" ? "" : entry
  if (axis === "device") return DEVICES[entry]!
  if (axis === "window") return `${entry} window`
  if (axis === "entry") return code(entry)
  if (saysWhetherThere(axis, entry, contract)) return `${entry === "set" ? "with" : "without"} ${code(axis)}`
  return `${code(axis)} is ${code(entry)}`
}

/** What a page calls a number, a token, `none`, or yes and no. A token loses its braces. */
export function endOf(end: End): string {
  if (typeof end === "boolean") return end ? "yes" : "no"
  return typeof end === "string" && end.startsWith("{") ? code(end.slice(1, -1)) : String(end)
}

export type Property = { name: ValueProperty | "underline"; value: End | AxisMap<End> }

/** What a part looks like, property by property. `on` only says on what its contrast is measured. */
export const propertiesOf = (part: Part): Property[] =>
  Object.entries(part)
    .filter(([name]) => name !== "about" && name !== "on")
    .map(([name, value]) => ({ name, value }) as Property)

/** Each branch of a value with the words for when it holds. */
export const readings = <E extends End>(
  value: E | AxisMap<E>,
  contract: Contract,
): { when: string; end: E }[] =>
  branches(value).map(({ axes, end }) => ({
    when: axes
      .map((branch) => whenOf(branch, contract))
      .filter(Boolean)
      .join(", "),
    end,
  }))

/** A value as a cell of a table: one line for each of its branches. */
export const cellOf = (value: End | AxisMap<End>, contract: Contract): string =>
  readings(value, contract)
    .map(({ when, end }) => (when ? `${when}: ${endOf(end)}` : endOf(end)))
    .join("<br>")
