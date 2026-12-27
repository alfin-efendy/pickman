// What the three switches say. The address of a page holds it, so that a page can be opened with it,
// loaded again and handed on.

import type { Primary } from "@pickman/svelte/theme"

/**
 * The six accents of the settings screen. Their colours stand in the spec, under S1: they are what
 * an application gives to the kit, not values of the kit.
 */
export const accents = {
  "black-and-white": { title: "Black and white", primary: undefined },
  sky: { title: "Sky", primary: "#0285f7" },
  violet: { title: "Violet", primary: "#7c4dff" },
  green: { title: "Green", primary: "#00be6a" },
  amber: { title: "Amber", primary: "#f9a300" },
  red: { title: "Red", primary: "#ee343b" },
} as const satisfies Record<string, { title: string; primary: Primary | undefined }>

export const modes = { system: "System", light: "Light", dark: "Dark" } as const
export const motions = { system: "System", reduced: "On" } as const

export type Choices = {
  mode: keyof typeof modes
  motion: keyof typeof motions
  accent: keyof typeof accents
}

const atRest: Choices = { mode: "system", motion: "system", accent: "black-and-white" }

/** What an address says. A value that does not exist counts as none. */
export function readChoices(search: URLSearchParams): Choices {
  const read = <Name extends keyof Choices>(name: Name, among: Record<Choices[Name], unknown>) => {
    const value = search.get(name)
    return value !== null && Object.hasOwn(among, value) ? (value as Choices[Name]) : atRest[name]
  }
  return { mode: read("mode", modes), motion: read("motion", motions), accent: read("accent", accents) }
}

/** The address of a page with these choices. */
export function addressOf(page: string, choices: Choices): string {
  const said = (Object.keys(atRest) as (keyof Choices)[]).filter((name) => choices[name] !== atRest[name])
  const search = new URLSearchParams(said.map((name) => [name, choices[name]])).toString()
  return `/${page}${search === "" ? "" : `?${search}`}`
}
