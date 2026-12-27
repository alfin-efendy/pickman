// Every example of the gallery by its place, such as `spinner/medium`, for the page of the runner and
// for a server. What stands around the pages has a place too.

import type { Component, ComponentProps } from "svelte"

import { mountedBy } from "../../src/components"
import type { Values } from "../../src/options"
import { pages } from "../../src/pages"
import Shown from "../../src/shown.svelte"
import type { Find } from "../runner/page"
import Around from "./around.svelte"
import { withGiven } from "./given"

/** The place of what stands around every page. */
export const AROUND = "around"

export const find: Find = ({ component: place }) => {
  const [page, name] = place.split("/")
  if (page === AROUND) return Around as Component<object> as Component<Values>
  const example = pages.find((one) => one.name === page)?.examples.find((one) => one.name === name)
  if (!example) return undefined
  if (example.component !== Shown) return withGiven(example.component, example.given)
  // Its component takes the options itself, so that a step can set them.
  const { of, example: written } = example.given as ComponentProps<typeof Shown>
  return mountedBy(written, of)
}
