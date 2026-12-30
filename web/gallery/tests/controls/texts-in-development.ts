// text-fields.spec.ts loads this into an empty page, on the server of the gallery, where the kit is not built
// for production.

import { flushSync, mount } from "svelte"

import TextsInDevelopment from "./texts-in-development.svelte"

function show(isNamed: boolean) {
  mount(TextsInDevelopment, { target: document.body, props: { isNamed } })
  flushSync()
}

Object.assign(window, { show })

export type InDevelopment = { show: typeof show }
