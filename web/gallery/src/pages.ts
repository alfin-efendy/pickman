// Every page of the gallery. A page is one folder in pages/, whose index.ts gives its examples, or the
// folder of a component in components/, whose examples stand in design/gallery/. It is found by its
// place, and its name is the name of the folder.

import type { Component } from "svelte"

import { kit, type KitComponent } from "./components"
import Shown from "./shown.svelte"

export type Example = {
  name: string
  // Whatever a component of a page takes stands in `given`.
  component: Component<any>
  given?: { [property: string]: unknown }
  /** It moves for ever, so nothing waits for it to rest. */
  moves?: boolean
}

export type Page = { name: string; title: string; examples: Example[] }

const found = import.meta.glob<{ default: Example[] }>("./pages/*/index.ts", { eager: true })

/** `dropdown-menu` is called "Dropdown menu". */
const titleOf = (name: string) => name.charAt(0).toUpperCase() + name.slice(1).replaceAll("-", " ")

/** The tokens and the motion first, then the others in the order of their names. */
const FIRST = ["tokens", "motion"]
const place = (name: string) => (FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length)

/** The examples of a component. The first one is written by hand, so that the documentation can show it. */
const examplesOf = (of: KitComponent): Example[] =>
  of.gallery.examples
    .filter(({ only }) => only?.includes("web") ?? true)
    .map((example, index) => ({
      name: example.name,
      moves: example.moves ?? false,
      ...(index === 0 ? { component: of.example } : { component: Shown, given: { of, example } }),
    }))

const ofComponents = [...kit].map(([name, of]) => ({ name, examples: examplesOf(of) }))

export const pages: Page[] = Object.entries(found)
  .map(([path, { default: examples }]) => ({ name: path.split("/")[2] as string, examples }))
  .concat(ofComponents)
  .map(({ name, examples }) => ({ name, title: titleOf(name), examples }))
  .sort((a, b) => place(a.name) - place(b.name) || (a.name < b.name ? -1 : 1))
