import type { Component } from "svelte"

import type { Find } from "../../runner/page"
import Trial from "./trial.svelte"

export const find: Find = ({ fixture }) =>
  fixture === undefined ? (Trial as Component<object> as Component<Record<string, unknown>>) : undefined
