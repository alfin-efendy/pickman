// Whether the look of a contract can be read. A text needs 4.5:1 on what it stands on. A part that
// names what it stands on and carries no text needs 3:1 there, on its fill or on its line.
//
// Every branch is measured, in light and in dark, on the page and on a card. What is disabled is
// exempt, and a value that a branch leaves out is unset and not measured.
//
// Where a contract leaves open which of two looks holds, both are measured: a text that could belong
// to several kinds of entry, an option that can be without a value, an opacity of what lies below.
// So a contract that means only one of them has to say so, and none passes in silence.

import { contrast, mix, over, type Mode, type Rgb } from "../../web/svelte/src/behavior/accent"
import type { Token } from "../generate/tokens"
import { entriesFor, kindsOf, type Kind, type Report } from "./options"
import type { Contract, Part, Value, ValueEnd } from "./types"
import { AXES, mapOf } from "./value"

const TEXT = 4.5
const GRAPHIC = 3

type Holding = "choice" | "state"
const isHolding = (axis: string): axis is Holding => axis === "choice" || axis === "state"

/**
 * One look of a component: the entry of each axis, and the choices and the states that hold. An
 * axis without an entry is an enum without a value. `words` is what a refusal says of it.
 */
type Look = {
  entries: Map<string, string | undefined>
  choice: string[]
  state: string[]
  words: [axis: string, entry: string][]
}

/** What a value is in one look, or nothing when that branch leaves it out. */
function valueIn(value: Value | undefined, look: Look): ValueEnd | undefined {
  if (value === undefined) return undefined
  const map = mapOf(value)
  if (!map) return value as ValueEnd
  const entries = new Map(map.entries)
  if (!isHolding(map.axis)) {
    const entry = look.entries.get(map.axis)
    return entry === undefined ? undefined : valueIn(entries.get(entry), look)
  }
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
  const names = named(values)
  const axes = [...names.keys()].filter((axis) => !isHolding(axis))
  const isField = (axis: string) => !Object.hasOwn(AXES, axis) && !Object.hasOwn(contract.options, axis)

  const entriesIn = (axis: string, kind: Kind | undefined): readonly (string | undefined)[] => {
    if (axis === "entry") return [kind?.name]
    if (Object.hasOwn(AXES, axis)) return AXES[axis as keyof typeof AXES]
    const entries = entriesFor(axis, contract, kinds, kind)
    return axis === "disabled" ? entries.filter((entry) => entry !== "true") : entries
  }

  // A contract does not say which part belongs to which kind of entry, so a part can belong to each.
  // Only one that no field has a say in can belong to none.
  const owners: (Kind | undefined)[] = axes.some(isField) ? kinds : [undefined, ...kinds]
  const found = new Map<string, Look>()
  for (const kind of owners) {
    const ways = axes.reduce<[string, string | undefined][][]>(
      (all, axis) => all.flatMap((way) => entriesIn(axis, kind).map((entry) => [...way, [axis, entry]])),
      [[]],
    )
    for (const way of ways) {
      const words = way.map(([axis, entry]): [string, string] => [axis, entry ?? "unset"])
      // A field that is missing can only be understood with the kind that misses it.
      const missing = way.some(([axis, entry]) => entry === undefined && isField(axis))
      if (kind && missing && !axes.includes("entry")) words.unshift(["entry", kind.name])
      found.set(JSON.stringify([way, words]), { entries: new Map(way), choice: [], state: [], words })
    }
  }

  let looks = [...found.values()]
  for (const axis of ["choice", "state"] as const) {
    const entries = AXES[axis].filter(
      (entry) => entry !== "rest" && entry !== "disabled" && names.get(axis)?.has(entry),
    )
    if (entries.length === 0) continue
    looks = looks.flatMap((look) =>
      subsets(entries).map((held): Look => ({
        ...look,
        [axis]: held,
        words: [...look.words, [axis, held.join(" and ") || "rest"]],
      })),
    )
  }
  return looks
}

/** One part in one look: its fill, and how much of the part is seen. */
type Layer = { fill: Rgb | undefined; opacity: number }

/**
 * What is seen where parts stand on each other, the lowest first, with something drawn on the last
 * one or without it. `fades` says whether the opacity of a part also holds for what stands on it.
 */
function seen([layer, ...above]: Layer[], surface: Rgb, drawn: Rgb | undefined, fades: boolean): Rgb {
  if (!layer) return drawn ? over(drawn, surface) : surface
  const filled = layer.fill ? over(layer.fill, surface) : surface
  if (fades || above.length === 0) return mix(surface, seen(above, filled, drawn, fades), layer.opacity)
  return seen(above, mix(surface, filled, layer.opacity), drawn, fades)
}

/**
 * The surface and the way to fade on which some colours are seen worst, with the contrast that the
 * best of them reaches there.
 */
function worstReading(
  layers: Layer[],
  colors: Rgb[],
  surfaces: { base: string; surface: Rgb }[],
): { base: string; ratio: number } | undefined {
  const below = layers.slice(0, -1)
  // Whether what stands on a part fades with it, a contract does not say.
  const ways = below.some(({ opacity }) => opacity < 1)
    ? [false, ...(below.some(({ opacity }) => opacity === 0) ? [] : [true])]
    : [true]
  const [worst] = surfaces
    .flatMap(({ base, surface }) =>
      ways.map((fades) => {
        const ground = seen(layers, surface, undefined, fades)
        const ratios = colors.map((color) => contrast(seen(layers, surface, color, fades), ground))
        return { base, ratio: Math.max(...ratios) }
      }),
    )
    .sort((a, b) => a.ratio - b.ratio)
  return worst
}

/** What is measured of a part in one look, with the words of the ratio. */
type Measured = { ratio: string; minimum: number; base: string; faded: boolean }

/** The words that refuse a part: where, in which look, and what it reaches there. */
function refusalOf(look: Look, mode: Mode, part: Part, { ratio, minimum, base, faded }: Measured): string {
  const isText = part.color !== undefined
  const branch = look.words.map(([axis, entry]) => `${axis} ${entry}`).join(", ")
  const own = isText && part.fill !== undefined ? "its own fill" : part.on
  const ground = own === undefined || own === "page" ? base : `${own} over ${base}`
  const found = isText
    ? `the text has a contrast of ${ratio}:1`
    : `the fill and the line reach only ${ratio}:1`
  const opacity = faded ? ", with the opacity" : ""
  return `in ${mode}${branch === "" ? "" : `, with ${branch}`}, ${found} on ${ground}${opacity}; it needs ${minimum}:1`
}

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

  const opacityOf = (part: Part, look: Look, mode: Mode): number => {
    const end = valueIn(part.opacity, look)
    if (end === undefined || end === "none") return 1
    const share = typeof end === "number" ? end : Number(tokens.get(end.slice(1, -1))![mode])
    return Math.min(1, Math.max(0, share))
  }

  const surfaces = [
    { base: "the page", token: tokens.get("color.background")! },
    { base: "a card", token: tokens.get("color.card")! },
  ]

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
    const minimum = isText ? TEXT : GRAPHIC
    const said = new Set<string>()
    for (const look of looksOf(contract, [...drawn, ...stack.flatMap((one) => [one.fill, one.opacity])])) {
      for (const mode of ["light", "dark"] as const) {
        const colors = drawn.map((value) => colorOf(value, look, mode)).filter((color) => color !== undefined)
        const layers = stack
          .map((one, index): Layer => {
            const fill = index === 0 && !isText ? undefined : colorOf(one.fill, look, mode)
            return { fill, opacity: opacityOf(one, look, mode) }
          })
          .reverse()
        if (colors.length === 0 || layers.at(-1)!.opacity === 0) continue
        const worst = worstReading(
          layers,
          colors,
          surfaces.map(({ base, token }) => ({ base, surface: token[mode] as Rgb })),
        )
        if (!worst || worst.ratio >= minimum) continue

        // Rounded down, so that no refusal says that 4.50 is below 4.5.
        const ratio = (Math.floor(worst.ratio * 100) / 100).toFixed(2)
        const options = look.words.filter(([axis]) => !isHolding(axis)).flat()
        // More states that change nothing are the same look.
        const same = [mode, ratio, ...options].join(" ")
        if (said.has(same)) continue
        said.add(same)

        const faded = layers.some(({ opacity }) => opacity < 1)
        report(
          ["parts", name, ...(isText ? ["color"] : [])],
          refusalOf(look, mode, part, { ratio, minimum, base: worst.base, faded }),
        )
      }
    }
  }
}
