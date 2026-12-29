// row.spec.ts loads this into an empty page on the server of the gallery, where frames and timers are those of
// the browser. `show` mounts the group of a-group.svelte, and gives what changes its options at once.

import { flushSync, mount } from "svelte"

import AGroup from "./a-group.svelte"
import InTheme from "./in-real-time.svelte"

function show(options: Record<string, unknown>) {
  const page = mount(InTheme, { target: document.body, props: { component: AGroup, options } })
  flushSync()
  return (changes: Record<string, unknown>) => {
    page.set(changes)
    flushSync()
  }
}

Object.assign(window, { show })

export type InRealTime = { show: typeof show }
