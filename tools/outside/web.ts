// The Svelte application: Vite builds it, and Chromium of Playwright opens what it built.

import { cpSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { BUN } from "../check/tool"
import { step, write } from "./job"
import type { Built, Job } from "./job"
import { fromBun } from "./lists"

const KIT = "@pickman/svelte"

/** What the application is built and tested with. */
const TOOLS = [
  "@playwright/test",
  "@sveltejs/ts-content-mapper",
  "@sveltejs/vite-plugin-svelte",
  "@types/bun",
  "svelte-check",
  "typescript",
  "vite",
]

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"))

export function web({ source, sources, folder, say }: Job): Built {
  // The versions that the kit is built with, so that none is written down here.
  const versions = json(join(source.root, "package.json")).devDependencies as Record<string, string>
  const of = (...names: string[]) => Object.fromEntries(names.map((name) => [name, versions[name]]))

  // A tag has to come from where it stands now, and not from what Bun kept of an earlier one.
  const env = source.git && { BUN_INSTALL_CACHE_DIR: join(folder, "..", "cache of bun") }
  const install = (place: string, kit: Record<string, string>): string[] => {
    const manifest = {
      name: "outside",
      private: true,
      type: "module",
      dependencies: { ...of("svelte"), ...kit },
      devDependencies: of(...TOOLS),
    }
    write(place, "package.json", JSON.stringify(manifest, null, 2))
    cpSync(join(source.root, "bunfig.toml"), join(place, "bunfig.toml"))
    step([BUN, "install"], place, env)
    return fromBun(step([BUN, "pm", "ls", "--all"], place, env))
  }

  say("installs, reads the types, builds, and presses the Button in Chromium")
  cpSync(sources, folder, { recursive: true })
  const list = install(folder, { [KIT]: source.svelte })
  step([BUN, "x", "svelte-check", "--fail-on-warnings"], folder)
  step([BUN, "x", "vite", "build"], folder)
  step([BUN, "test", "./press.ts"], folder)

  // Bun lists the address that the kit came from in place of its version.
  const { version } = json(join(folder, "node_modules", KIT, "package.json")) as { version: string }
  return {
    open: "bun x vite preview --open",
    comparisons: [
      {
        what: "the application",
        without: install(`${folder} without the kit`, {}),
        with: list.map((entry) => (entry.startsWith(`${KIT} `) ? `${KIT} ${version}` : entry)),
        adds: [`${KIT} ${source.version}`],
      },
    ],
  }
}
