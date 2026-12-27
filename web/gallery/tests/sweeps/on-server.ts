// A module of the gallery as a server imports it, with its Svelte compiled for a server.

import { join } from "node:path"

import { svelte } from "@sveltejs/vite-plugin-svelte"
import { createServer, type RunnableDevEnvironment } from "vite"

/** Nothing is bundled ahead, so that several tests can do this in one checkout at the same time. */
const asItIs = { noDiscovery: true, include: [], exclude: ["svelte"] }

/** `entry` is a path from `web/gallery/`. */
export async function onServer<Module>(entry: string): Promise<Module> {
  const server = await createServer({
    configFile: false,
    root: join(import.meta.dirname, "..", ".."),
    logLevel: "error",
    mode: "development",
    appType: "custom",
    plugins: [svelte({ configFile: false })],
    // It serves nobody: only its modules are of use.
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: asItIs,
    environments: { ssr: { optimizeDeps: asItIs } },
  })
  try {
    return await (server.environments.ssr as RunnableDevEnvironment).runner.import<Module>(`/${entry}`)
  } finally {
    await server.close()
  }
}
