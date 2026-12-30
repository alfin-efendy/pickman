// A page of the runner as files, built in memory. A case opens it in a few milliseconds, and it can be
// built with either Svelte of versions.json.

import { join } from "node:path"

import type { BrowserContext, Page } from "@playwright/test"
import { svelte } from "@sveltejs/vite-plugin-svelte"
import * as newest from "svelte/compiler"
import { build, type InlineConfig } from "vite"

export type Bundle = {
  /** The version of the Svelte that it was built with. */
  svelte: string
  files: ReadonlyMap<string, string | Uint8Array>
  script: string
  styles: string[]
}

const NODE_ENV = process.env["NODE_ENV"]
let building = 0

/**
 * Lets Vite work as for a page that is built. It writes that into the environment, where a gallery that
 * a test starts later would find it and keep the reports to itself that it has for a developer. So the
 * environment is as before when the last one is done.
 */
export async function asBuilt<Result>(work: () => Promise<Result>): Promise<Result> {
  building++
  process.env["NODE_ENV"] = "production"
  try {
    return await work()
  } finally {
    building--
    if (building === 0 && NODE_ENV === undefined) delete process.env["NODE_ENV"]
    else if (building === 0) process.env["NODE_ENV"] = NODE_ENV
  }
}

/** The package that holds the oldest Svelte. Its types are written for the name `svelte` alone. */
const OLDEST: string = "svelte-oldest"

/** One of the two Sveltes of versions.json. */
export type Which = "newest" | "oldest"

export const compilerOf = async (which: Which) =>
  which === "newest" ? newest : ((await import(`${OLDEST}/compiler`)) as typeof newest)

/** Both the kit and what its compiler writes import `svelte`. */
export const sveltesFor = (which: Which) =>
  which === "oldest" ? [{ find: /^svelte(?=\/|$)/, replacement: OLDEST }] : []

/** The module `entry`, a path from `web/gallery/`, with everything that it imports. */
export async function bundle(entry: string, which: Which = "newest"): Promise<Bundle> {
  const compiler = await compilerOf(which)
  const settings: InlineConfig = {
    configFile: false,
    root: join(import.meta.dirname, "..", ".."),
    logLevel: "error",
    mode: "development",
    plugins: [svelte({ configFile: false, ...(which === "oldest" && { compiler }) })],
    resolve: { alias: sveltesFor(which) },
    build: {
      write: false,
      minify: false,
      cssCodeSplit: false,
      assetsInlineLimit: 0,
      modulePreload: false,
      rollupOptions: { input: join(import.meta.dirname, "..", "..", entry) },
    },
  }
  const built = await asBuilt(() => build(settings))
  if (!("output" in built)) throw new Error(`Vite built no page of ${entry}`)
  const files = new Map(
    built.output.map((file) => [file.fileName, file.type === "chunk" ? file.code : file.source] as const),
  )
  const script = built.output.find((file) => file.type === "chunk" && file.isEntry)!.fileName
  return {
    svelte: compiler.VERSION,
    files,
    script,
    styles: [...files.keys()].filter((name) => name.endsWith(".css")),
  }
}

/** An address that no server answers: the bundle does. It counts as safe, as every localhost. */
const ORIGIN = "http://localhost/"

const KINDS: Record<string, string> = { js: "text/javascript", css: "text/css", woff2: "font/woff2" }

/** What a server has rendered of a page. */
export type Rendered = { head: string; body: string }

/** Opens the bundle in a new page, empty or as a server has rendered it. */
export async function openBundle(
  context: BrowserContext,
  { files, script, styles }: Bundle,
  { head, body }: Rendered = { head: "", body: "" },
): Promise<Page> {
  const links = styles.map((name) => `<link rel="stylesheet" href="${name}" />`).join("")
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><title>case</title>${links}${head}</head><body>${body}<script type="module" src="${script}"></script></body></html>`
  await context.route(`${ORIGIN}**`, (route) => {
    const name = new URL(route.request().url()).pathname.slice(1)
    const file = name === "" ? html : files.get(name)
    if (file === undefined) return route.fulfill({ status: 404 })
    const contentType = KINDS[name.split(".").at(-1)!] ?? "text/html"
    return route.fulfill({ contentType, body: typeof file === "string" ? file : Buffer.from(file) })
  })
  const page = await context.newPage()
  await page.goto(ORIGIN)
  return page
}
