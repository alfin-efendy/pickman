// The gallery of the web. Its server renders each page, as the server of an application does, and the
// browser takes it over: a page has its theme before JavaScript runs, and can be read without it.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { svelte } from "@sveltejs/vite-plugin-svelte"
import { defineConfig, normalizePath } from "vite"
import type { EnvironmentModuleNode, Plugin, RunnableDevEnvironment, ViteDevServer } from "vite"

type Entry = typeof import("./src/server")

const ENTRY = "/src/server.ts"

/** The stylesheets of everything that the entry imports. Vite itself brings them with JavaScript. */
function stylesheets(server: ViteDevServer): string[] {
  const seen = new Set<EnvironmentModuleNode>()
  const found: string[] = []
  const walk = (module: EnvironmentModuleNode | undefined) => {
    if (!module || seen.has(module)) return
    seen.add(module)
    if (/\.css$/.test(module.url)) found.push(module.url)
    for (const imported of module.importedModules) walk(imported)
  }
  const { moduleGraph } = server.environments.ssr
  for (const module of moduleGraph.getModulesByFile(normalizePath(join(server.config.root, ENTRY))) ?? [])
    walk(module)
  return found
}

async function answer(server: ViteDevServer, asked: URL): Promise<{ status: number; html: string }> {
  const { runner } = server.environments.ssr as RunnableDevEnvironment
  const { renderPage } = await runner.import<Entry>(ENTRY)
  const { status, head, body } = await renderPage(asked)
  const links = stylesheets(server).map(
    (url) => `<link rel="stylesheet" href="${url.replaceAll("&", "&amp;")}" />`,
  )
  const page = await server.transformIndexHtml(
    asked.pathname,
    readFileSync(join(server.config.root, "index.html"), "utf8"),
  )
  const html = page.replace("<!--head-->", () => links.join("") + head).replace("<!--body-->", () => body)
  return { status, html }
}

function renderedPages(): Plugin {
  return {
    name: "pickman-gallery:rendered-pages",
    configureServer(server) {
      // Behind everything that Vite serves itself.
      return () => {
        server.middlewares.use((request, response, next) => {
          const asked = new URL(request.originalUrl ?? "/", "http://gallery")
          if (!/^\/[a-z0-9-]*$/.test(asked.pathname)) return next()
          answer(server, asked).then(({ status, html }) => {
            response.writeHead(status, { "content-type": "text/html; charset=utf-8" })
            response.end(html)
          }, next)
        })
      }
    },
  }
}

// Nothing is bundled ahead, so two servers of one checkout share no folder, and no page loads itself
// again because a server has found one more package.
const asItIs = { noDiscovery: true, include: [], exclude: ["svelte"] }

export default defineConfig({
  root: import.meta.dirname,
  appType: "custom",
  plugins: [svelte({ configFile: false }), renderedPages()],
  optimizeDeps: asItIs,
  environments: { ssr: { optimizeDeps: asItIs } },
  server: { host: "127.0.0.1" },
})
