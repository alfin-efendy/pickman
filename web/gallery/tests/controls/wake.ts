// The scripts of a page that a server has rendered. They take it over when a test calls `wake`, as on a
// slow line, where a user is there before them.

import { flushSync, hydrate } from "svelte"

import FieldsFromAServer from "./fields-from-a-server.svelte"
import FromAServer from "./from-a-server.svelte"
import PopoversFromAServer from "./popovers-from-a-server.svelte"

const pages = { controls: FromAServer, popovers: PopoversFromAServer, fields: FieldsFromAServer }

function wake(): void {
  const target = document.getElementById("page")!
  hydrate(pages[target.dataset["name"] as keyof typeof pages], { target })
  flushSync()
}

Object.assign(window, { wake })

export type Waking = { wake: typeof wake }
