// Every component that has a page: one folder in components/, with `example.svelte` and a file for
// each fixture. The contract says what it is called and which options it changes, and its file in
// design/gallery/ which examples it has.

import type { Component } from "svelte"

import { componentNamed } from "../../../tools/contracts/names"
import type { Contract, Example, Gallery } from "../../../tools/contracts/types"
import type { Values } from "./options"

export type KitComponent = {
  contract: Contract
  /** The component of the package, as an application imports it. */
  component: Component<Values>
  /** The first example of its page, written by hand. */
  example: Component<Values>
  /** By their names in the contract. */
  fixtures: ReadonlyMap<string, Component<Values>>
  gallery: Gallery
}

/** What an example mounts: the component alone, or a fixture around it. Nothing when nobody wrote that one. */
export const mountedBy = ({ fixture }: Example, of: KitComponent): Component<Values> | undefined =>
  fixture === undefined ? of.component : of.fixtures.get(fixture)

type Module = { [name: string]: unknown }

const contracts = import.meta.glob<Contract>("../../../design/components/*.json", {
  eager: true,
  import: "default",
})
const galleries = import.meta.glob<Gallery>("../../../design/gallery/*.json", {
  eager: true,
  import: "default",
})
const packages = import.meta.glob<Module>("../../svelte/src/*/index.ts", { eager: true })
const written = import.meta.glob<Component<Values>>("./components/*/*.svelte", {
  eager: true,
  import: "default",
})

/** The components by the names of their files, such as `dropdown-menu`. */
export const kit: ReadonlyMap<string, KitComponent> = new Map(
  Object.values(contracts).flatMap((contract) => {
    const { file } = componentNamed(contract.name)!
    const folder = `./components/${file}/`
    const example = written[`${folder}example.svelte`]
    // What an application calls, such as a Toast, is no component. A file of its name here calls it.
    const component =
      packages[`../../svelte/src/${file}/index.ts`]?.[contract.name] ?? written[`${folder}${file}.svelte`]
    if (!example || !component) return []
    const fixtures = Object.keys(contract.fixtures ?? {}).flatMap((name) => {
      const fixture = written[`${folder}${name}.svelte`]
      return fixture ? [[name, fixture] as const] : []
    })
    const one: KitComponent = {
      contract,
      component: component as Component<Values>,
      example,
      fixtures: new Map(fixtures),
      gallery: galleries[`../../../design/gallery/${file}.json`]!,
    }
    return [[file, one] as const]
  }),
)
