// The gallery of the web: a list of all pages, and each page with its examples and with switches for
// mode, reduced motion and accent. The server has rendered it; here the browser takes it over.

import { hydrate } from "svelte"

import { readChoices } from "./choices"
import Gallery from "./gallery.svelte"

hydrate(Gallery, {
  target: document.getElementById("gallery") as HTMLElement,
  props: { name: location.pathname.slice(1), choices: readChoices(new URLSearchParams(location.search)) },
})
