import type { Component } from "svelte"

import type { Find } from "../../runner/page"
import { withGiven } from "../given"
import Field from "./field.svelte"
import Trial from "./trial.svelte"

export const find: Find = ({ component, fixture }) => {
  if (fixture !== undefined) return undefined
  if (component === "given") return withGiven(Trial, { html: "<p>Given by its page</p>" })
  if (component === "field") return Field
  return Trial as Component<object> as Component<Record<string, unknown>>
}
