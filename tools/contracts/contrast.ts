// Whether the look of a contract can be read. A text needs 4.5:1 on what it stands on. A part that
// names what it stands on and carries no text needs 3:1 there, on its fill or on its line.
//
// Every branch is measured, in light and in dark, on the page and on a card. What is disabled is
// exempt, and a value that a branch leaves out is unset and not measured.

import { contrast, over, type Mode, type Rgb } from "../../web/svelte/src/behavior/accent"
import type { Token } from "../generate/tokens"
import { axesOf, kindsOf, type Report } from "./options"
import type { Contract, Part, Value, ValueEnd } from "./types"
import { AXES, mapOf } from "./value"

const TEXT = 4.5
const GRAPHIC = 3

type Holding = "choice" | "state"
const isHolding = (axis: string): axis is Holding => axis === "choice" || axis === "state"

/** One look of a component: the entry of each axis, and the choices and the states that hold. */
type Look = { entries: Map<string, string>; choice: string[]; state: string[] }

/** What a value is in one look, or nothing when that branch leaves it out. */
function valueIn(value: Value | undefined, look: Look): ValueEnd | undefined {
  if (value === undefined) return undefined
  const map = mapOf(value)
  if (!map) return value as ValueEnd
  const entries = new Map(map.entries)
  if (!isHolding(map.axis)) return valueIn(entries.get(look.entries.get(map.axis)!), look)
  // Only what the map names competes, and the last one in the order of the axis wins.
  const winner = look[map.axis].filter((entry) => entries.has(entry)).at(-1) ?? "rest"
  return valueIn(entries.get(winner), look)
}

/** The axes that some values name, each with the entries that they name. */
function named(
  values: (Value | undefined)[],
  found = new Map<string, Set<string>>(),
): Map<string, Set<string>> {
  for (const value of values) {
    const map = value === undefined ? undefined : mapOf(value)
    if (!map) continue
    const entries = found.get(map.axis) ?? new Set()
    found.set(map.axis, entries)
    for (const [entry, inner] of map.entries) {
      entries.add(entry)
      named([inner], found)
    }
  }
  return found
}

/** Every choice of some entries, the smallest first: none, each alone, each pair, and so on. */
const subsets = (entries: string[]): string[][] =>
  entries
    .reduce<string[][]>((sets, entry) => [...sets, ...sets.map((set) => [...set, entry])], [[]])
    .sort((a, b) => a.length - b.length)

/** Every look in which some values can differ. */
function looksOf(contract: Contract, values: (Value | undefined)[]): Look[] {
  const kinds = kindsOf(contract.options)
  const axes = axesOf(contract, kinds)
  const names = named(values)
  let looks: Look[] = [{ entries: new Map(), choice: [], state: [] }]
  for (const axis of names.keys()) {
    if (isHolding(axis)) continue
    const entries = (axes.get(axis) ?? []).filter((entry) => !(axis === "disabled" && entry === "true"))
    looks = looks.flatMap((look) =>
      entries.map((entry) => ({ ...look, entries: new Map(look.entries).set(axis, entry) })),
    )
  }
  // A kind of entry without a field has that field in no look: it is off, or unset.
  looks = looks.filter(({ entries }) => {
    const kind = entries.get("entry")
    if (kind === undefined) return true
    return [...entries].every(
      ([axis, entry]) =>
        axis === "entry" ||
        axis in AXES ||
        Object.hasOwn(contract.options, axis) ||
        kinds.some((one) => one.name === kind && one.fields.has(axis)) ||
        entry === "false" ||
        entry === "unset",
    )
  })
  for (const axis of ["choice", "state"] as const) {
    const entries = AXES[axis].filter(
      (entry) => entry !== "rest" && entry !== "disabled" && names.get(axis)?.has(entry),
    )
    looks = looks.flatMap((look) => subsets(entries).map((held) => ({ ...look, [axis]: held })))
  }
  return looks.map((look) => ({
    ...look,
    // The words of a refusal name an axis only when a value names it.
    entries: new Map([
      ...look.entries,
      ...(["choice", "state"] as const)
        .filter((axis) => names.has(axis))
        .map((axis): [string, string] => [axis, look[axis].join(" and ") || "rest"]),
    ]),
  }))
}

/** What something stands on: a colour without alpha, and which of the two surfaces lies below it all. */
type Ground = { color: Rgb; base: "page" | "card" }

export function checkContrast(contract: Contract, tokens: Map<string, Token>, report: Report): void {
  const parts = new Map(Object.entries(contract.parts))

  /** The parts from this one down to the page. A circle has no lowest part. */
  const stackOf = (name: string): Part[] | undefined => {
    const seen: string[] = []
    for (
      let next: string | undefined = name;
      next !== undefined && next !== "page";
      next = parts.get(next)?.on
    ) {
      if (seen.includes(next)) return undefined
      seen.push(next)
    }
    return seen.map((one) => parts.get(one)!)
  }

  const colorOf = (value: Value | undefined, look: Look, mode: Mode): Rgb | undefined => {
    const end = valueIn(value, look)
    if (typeof end !== "string" || end === "none") return undefined
    return tokens.get(end.slice(1, -1))![mode] as Rgb
  }

  /** What lies on top of a stack of parts: each fill, laid over the one below it. */
  const groundsOf = (stack: Part[], look: Look, mode: Mode): Ground[] => {
    const surface = (name: string) => tokens.get(name)![mode] as Rgb
    const fills = stack.map((part) => colorOf(part.fill, look, mode)).reverse()
    return (
      [
        ["page", "color.background"],
        ["card", "color.card"],
      ] as const
    ).map(([base, name]) => ({
      base,
      color: fills.reduce<Rgb>((below, fill) => (fill ? over(fill, below) : below), surface(name)),
    }))
  }

  for (const [name, part] of parts) {
    const stack = stackOf(name)
    if (!stack) {
      report(["parts", name, "on"], "the parts stand on each other in a circle, so none stands on the page")
      continue
    }
    const isText = part.color !== undefined
    const carriesText = [...parts.values()].some((other) => other.on === name && other.color !== undefined)
    if (!isText && (part.on === undefined || carriesText)) continue

    // A text stands on the fill of its own part, where that has one. A fill or a line stands on
    // what is below the part.
    const drawn = isText ? [part.color] : [part.fill, part.line]
    const below = isText ? stack : stack.slice(1)
    const minimum = isText ? TEXT : GRAPHIC
    const said = new Set<string>()
    for (const look of looksOf(contract, [...drawn, ...below.map((one) => one.fill)])) {
      for (const mode of ["light", "dark"] as const) {
        const colors = drawn.map((value) => colorOf(value, look, mode)).filter((color) => color !== undefined)
        if (colors.length === 0) continue
        const [worst] = groundsOf(below, look, mode)
          .map(({ base, color: ground }) => ({
            base,
            ratio: Math.max(...colors.map((color) => contrast(over(color, ground), ground))),
          }))
          .sort((a, b) => a.ratio - b.ratio)
        if (!worst || worst.ratio >= minimum) continue

        // Rounded down, so that no refusal says that 4.50 is below 4.5.
        const ratio = (Math.floor(worst.ratio * 100) / 100).toFixed(2)
        const options = [...look.entries].filter(([axis]) => !isHolding(axis)).flat()
        // More states that change nothing are the same look.
        const same = [mode, ratio, ...options].join(" ")
        if (said.has(same)) continue
        said.add(same)

        const branch = [...look.entries].map(([axis, entry]) => `${axis} ${entry}`).join(", ")
        const surface = worst.base === "page" ? "the page" : "a card"
        const own = isText && part.fill !== undefined ? "its own fill" : part.on
        const ground = own === undefined || own === "page" ? surface : `${own} over ${surface}`
        const found = isText
          ? `the text has a contrast of ${ratio}:1`
          : `the fill and the line reach only ${ratio}:1`
        report(
          ["parts", name, ...(isText ? ["color"] : [])],
          `in ${mode}${branch === "" ? "" : `, with ${branch}`}, ${found} on ${ground}; it needs ${minimum}:1`,
        )
      }
    }
  }
}
