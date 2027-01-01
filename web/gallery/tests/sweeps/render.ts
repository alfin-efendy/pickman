// A page of the runner as a server renders it, with the same component on it as in the browser.

import type { Component } from "svelte"
import { render } from "svelte/server"

import type { Rendered } from "../runner/bundle"
import type { Find, Scene } from "../runner/page"
import Application from "../runner/page.svelte"

export type Render = (scene: Scene) => Promise<Rendered>

export const renderWith =
  (find: Find): Render =>
  async (scene) => {
    const component = find(scene)
    if (!component) throw new Error(`there is no ${scene.component} to render`)
    // `any`, because the properties come from a scene that a test writes, which no type checks.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { head, body } = await render(Application as Component<any>, { props: { ...scene, component } })
    return { head, body }
  }
