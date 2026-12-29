// A value of a contract: a number, a token, `none`, or a map along one axis, whose entries hold
// values again. The rules for its axes stand in the description of `value` in the schema.

import type { AxisMap } from "./types"

/**
 * The axes that every contract has, each with its entries. Where several choices or several states
 * hold at once, only those that a map names compete, and the last one in this order wins. When the
 * map names none of them, `rest` counts.
 */
export const AXES = {
  choice: ["rest", "checked", "mixed", "selected", "open"],
  state: ["rest", "hover", "active", "pressed", "focus", "error", "loading", "disabled"],
  device: ["pointer", "touch"],
  window: ["compact", "wide"],
} as const

export type End = string | number | boolean

/** One way through the maps of a value: the axes with their entries, and what stands at its end. */
export type Branch<E extends End = End> = { axes: { axis: string; entry: string }[]; end: E }

/** The axis of a map and its entries, or nothing for what stands at an end. */
export function mapOf<E extends End>(
  value: E | AxisMap<E>,
): { axis: string; entries: [string, E | AxisMap<E>][] } | undefined {
  if (typeof value !== "object") return undefined
  const [axis, entries] = Object.entries(value)[0]!
  return { axis, entries: Object.entries(entries) }
}

/** Every branch of a value, in the order of the file. A value without a map is one branch. */
export function branches<E extends End>(value: E | AxisMap<E>): Branch<E>[] {
  const map = mapOf(value)
  if (!map) return [{ axes: [], end: value as E }]
  return map.entries.flatMap(([entry, inner]) =>
    branches(inner).map(({ axes, end }) => ({ axes: [{ axis: map.axis, entry }, ...axes], end })),
  )
}
