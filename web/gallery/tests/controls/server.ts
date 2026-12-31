// A page of controls as a server renders it.

import type { Component } from "svelte"
import { render } from "svelte/server"

import type { Rendered } from "../runner/bundle"
import FromAServer from "./from-a-server.svelte"
import PopoversFromAServer from "./popovers-from-a-server.svelte"

const pages = { controls: FromAServer, popovers: PopoversFromAServer }

export type ServerPage = keyof typeof pages

export async function renderControls(name: ServerPage): Promise<Rendered> {
  const { head, body } = await render(pages[name] as Component)
  return { head, body: `<div id="page" data-name="${name}">${body}</div>` }
}
