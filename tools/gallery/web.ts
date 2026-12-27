// The gallery of the web: a server of its own, which renders each page and hands it to the browser.
// The switches of the page stand in its address.

import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { notInstalled } from "../check/tool"
import type { Choices } from "./index"

const ROOT = join(import.meta.dir, "..", "..")
const GALLERY = join(ROOT, "web", "gallery")

/** Where the pages stand, each in a folder of its name: the ones of the components have their own place. */
const PAGES = ["pages", "components"].map((folder) => join(GALLERY, "src", folder))

/** What a choice may say. index.ts looks at the accents. */
const MAY: Record<string, string[]> = { mode: ["system", "light", "dark"], motion: ["system", "reduced"] }

function refuse(line: string): 2 {
  console.error(`bun run gallery: ${line}`)
  return 2
}

/** It serves until it is stopped. */
export async function open(page: string | undefined, choices: Choices): Promise<number> {
  if (choices["device"] !== undefined) return refuse("--device is no choice of the web.")
  for (const [choice, may] of Object.entries(MAY)) {
    const value = choices[choice]
    if (value !== undefined && !may.includes(value))
      return refuse(`${value} is no ${choice}. The ${choice}s are ${may.join(", ")}.`)
  }
  const pages = PAGES.filter((folder) => existsSync(folder)).flatMap((folder) => readdirSync(folder))
  if (page !== undefined && !pages.includes(page))
    return refuse(`there is no page called ${page}. The pages are ${pages.join(", ")}.`)

  const missing = notInstalled(ROOT, ["vite", "svelte", "@sveltejs/vite-plugin-svelte"])
  for (const { place, reason } of missing) console.error(`${place}: ${reason}`)
  if (missing.length > 0) return 1

  const search = new URLSearchParams(choices).toString()
  const { createServer } = await import("vite")
  // Vite takes the next port when this one is taken, so two checkouts can serve side by side.
  const server = await createServer({
    configFile: join(GALLERY, "vite.config.ts"),
    server: { open: `/${page ?? ""}${search === "" ? "" : `?${search}`}` },
  })
  await server.listen()
  const { origin } = new URL(server.resolvedUrls?.local[0] as string)
  console.log(`The gallery of the web: ${origin}${server.config.server.open}`)
  return await new Promise<never>(() => {})
}
