// Every page of the gallery. A page is one folder in pages/, whose index.ts gives its examples, and
// is found by its place. Its name is the name of the folder.

import type { Component } from "svelte"

export type Example = {
  name: string
  component: Component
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

export const pages: Page[] = Object.entries(found)
  .map(([path, { default: examples }]) => {
    const name = path.split("/")[2] as string
    return { name, title: titleOf(name), examples }
  })
  .sort((a, b) => place(a.name) - place(b.name) || (a.name < b.name ? -1 : 1))
