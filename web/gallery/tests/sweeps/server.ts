// The gallery as a server has it: every example that it finds, and the way to render one.

import type { ComponentProps } from "svelte"

import type { Contract } from "../../../../tools/contracts/types"
import { kit } from "../../src/components"
import { pages, type Page } from "../../src/pages"
import Shown from "../../src/shown.svelte"
import type { Exhibit } from "./alone"
import { AROUND, find } from "./find"
import { renderWith } from "./render"

/** Of a page that shows no component, such as `tokens`. */
const noContract: Contract = {
  name: "The gallery",
  use: "",
  platforms: { web: true, flutter: true, egui: true },
  options: {},
  parts: {},
  access: { role: "none" },
  cases: [],
}

type Found = Omit<Exhibit, "asked"> & { contract: Contract; component: string }

/** Every example of every page. The first one of a component stands in a file, and takes no options. */
export const examples: Found[] = pages.flatMap(({ name: page, examples }) =>
  examples.map(({ component, given, live: _, ...example }) => ({
    page,
    example: component === Shown ? (given as ComponentProps<typeof Shown>).example : bare(example),
    isByHand: component !== Shown,
    contract: kit.get(page)?.contract ?? noContract,
    component: `${page}/${example.name}`,
  })),
)

/** Without the options and the fixture that the file of the example has itself. */
function bare({ with: _, fixture: __, ...example }: Exhibit["example"]): Exhibit["example"] {
  return example
}

const empty: Page = { name: "empty", title: "Empty", examples: [] }

/** What stands around every page: the list of them all, and the frame with its switches. */
export const around: Found[] = [{ name: "list" }, { name: "frame", with: { page: empty } }].map(
  (example) => ({
    page: AROUND,
    example,
    isByHand: true,
    contract: noContract,
    component: `${AROUND}/${example.name}`,
  }),
)

export const render = renderWith(find)
