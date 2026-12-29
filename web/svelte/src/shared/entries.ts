// The entries of a group as the kit takes them, and what a developer hears about them.

import { report } from "../theme/report"

type Entry = { readonly value: string }

/** The entries without those that repeat a value: of two with the same one, the first counts. */
export const withoutRepeats = <One extends Entry>(entries: readonly One[]): One[] =>
  entries.filter(({ value }, index) => entries.findIndex((one) => one.value === value) === index)

/** Tells which value stands there twice, and which one of `asked` no entry has. */
export function reportEntries(place: string, entries: readonly Entry[], asked: readonly string[]): void {
  const values = entries.map(({ value }) => value)
  const twice = values.find((value, index) => values.indexOf(value) !== index)
  if (twice !== undefined) report(place, `two entries have the value "${twice}", and the first one counts.`)
  const unknown = asked.find((value) => !values.includes(value))
  if (unknown !== undefined) report(place, `no entry has the value "${unknown}".`)
}
