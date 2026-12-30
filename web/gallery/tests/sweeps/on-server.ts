// A module of the gallery as a server imports it, with its Svelte compiled for a server.

import { join } from "node:path"

import { svelte } from "@sveltejs/vite-plugin-svelte"
import { createServer, type InlineConfig, type RunnableDevEnvironment } from "vite"

import { asBuilt, compilerOf, sveltesFor, type Which } from "../runner/bundle"

/** Nothing is bundled ahead, so that several tests can do this in one checkout at the same time. */
const asItIs = { noDiscovery: true, include: [], exclude: ["svelte", "svelte-oldest"] }

const settingsFor = async (which: Which): Promise<InlineConfig> => ({
  configFile: false,
  root: join(import.meta.dirname, "..", ".."),
  logLevel: "error",
  mode: "development",
  appType: "custom",
  plugins: [svelte({ configFile: false, compiler: await compilerOf(which) })],
  resolve: { alias: sveltesFor(which) },
  // It serves nobody: only its modules are of use.
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: asItIs,
  environments: { ssr: { optimizeDeps: asItIs } },
})

/** `entry` is a path from `web/gallery/`. */
export const onServer = <Module>(entry: string, which: Which = "newest"): Promise<Module> =>
  asBuilt(async () => {
    const server = await createServer(await settingsFor(which))
    try {
      return await (server.environments.ssr as RunnableDevEnvironment).runner.import<Module>(`/${entry}`)
    } finally {
      await server.close()
    }
  })
