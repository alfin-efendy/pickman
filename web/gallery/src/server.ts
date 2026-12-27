import { render } from "svelte/server"

import { readChoices } from "./choices"
import Gallery from "./gallery.svelte"
import { pages } from "./pages"

/** The page at an address, with 404 for a name that no page has. */
export async function renderPage(asked: URL): Promise<{ status: number; head: string; body: string }> {
  const name = asked.pathname.slice(1)
  const { head, body } = await render(Gallery, { props: { name, choices: readChoices(asked.searchParams) } })
  return { status: name === "" || pages.some((page) => page.name === name) ? 200 : 404, head, body }
}
