// A page of controls as a server renders it.

import { render } from "svelte/server"

import type { Rendered } from "../runner/bundle"
import FromAServer from "./from-a-server.svelte"

export async function renderControls(): Promise<Rendered> {
  const { head, body } = await render(FromAServer)
  return { head, body: `<div id="page">${body}</div>` }
}
