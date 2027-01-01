// Every page of the gallery. A page is one folder in pages/, whose index.ts gives its examples, or the
// folder of a component in components/, whose examples stand in design/gallery/. It is found by its
// place, and its name is the name of the folder.

import type { Component } from "svelte"

import type { Example as Written } from "../../../tools/contracts/types"
import { kit, type KitComponent } from "./components"
import Shown from "./shown.svelte"

/**
 * An example as its page and its picture show it. The page leaves out what only the picture has: the
 * steps, the window and the text size. One that is longer than 1200 by 800 needs a window of its own.
 */
export type Example = Pick<Written, "name" | "moves" | "do" | "window" | "textScale"> & {
  // Whatever a component of a page takes stands in `given`.
  // `any`, because each component has properties of its own, and no one type takes them all.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: Component<any>
  given?: { [property: string]: unknown }
  /** What it takes in place of that on the live page, where it stands among others. */
  live?: { [property: string]: unknown }
}

export type Page = { name: string; title: string; examples: Example[] }

const found = import.meta.glob<{ default: Example[] }>("./pages/*/index.ts", { eager: true })

/** `dropdown-menu` is called "Dropdown menu". */
const titleOf = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " ")

/** The tokens and the motion first, then the others in the order of their names. */
const FIRST = ["tokens", "motion"]
const place = (name: string) => (FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length)

/**
 * Panels that are open from the start would cover each other on one page, and take each other's presses. Alone
 * in its window, for a picture, a case or a sweep, an example is as its file has it.
 */
const closed = (example: Written): Written =>
  example.with?.["open"] === true ? { ...example, with: { ...example.with, open: false } } : example

/** The examples of a component. The first one is written by hand, so that the documentation can show it. */
const examplesOf = (of: KitComponent): Example[] =>
  of.gallery.examples
    .filter(({ only }) => only?.includes("web") ?? true)
    .map((example, index) => ({
      ...example,
      ...(index === 0
        ? { component: of.example, ...(example.with?.["open"] === true && { live: { startsOpen: false } }) }
        : { component: Shown, given: { of, example }, live: { of, example: closed(example) } }),
    }))

const ofComponents = [...kit].map(([name, of]) => ({ name, examples: examplesOf(of) }))

export const pages: Page[] = Object.entries(found)
  .map(([path, { default: examples }]) => ({ name: path.split("/")[2] as string, examples }))
  .concat(ofComponents)
  .map(({ name, examples }) => ({ name, title: titleOf(name), examples }))
  .sort((a, b) => place(a.name) - place(b.name) || (a.name < b.name ? -1 : 1))
