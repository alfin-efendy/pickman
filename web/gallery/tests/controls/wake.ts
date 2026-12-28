// The scripts of a page that a server has rendered. They take it over when a test calls `wake`, as on a
// slow line, where a user is there before them.

import { flushSync, hydrate } from "svelte"

import FromAServer from "./from-a-server.svelte"

function wake(): void {
  hydrate(FromAServer, { target: document.getElementById("page")! })
  flushSync()
}

Object.assign(window, { wake })

export type Waking = { wake: typeof wake }
