// The page of the runner's own tests. It knows one component and its fixture.

import type { Component } from "svelte"

import { openStage } from "../page"
import Trial from "./trial.svelte"
import WithField from "./with-field.svelte"

openStage(({ fixture }) => {
  if (fixture === undefined) return Trial as Component<object> as Component<Record<string, unknown>>
  if (fixture === "with-field") return WithField as Component<object> as Component<Record<string, unknown>>
  return undefined
})
