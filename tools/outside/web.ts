// The Svelte application: Vite builds it, and Chromium of Playwright opens what it built.

import { cpSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { BUN } from "../check/tool"
import { step, write } from "./job"
import type { Built, Job } from "./job"
import { fromBun } from "./lists"
import type { Comparison } from "./lists"
import type { Source } from "./source"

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

/** The versions that the kit is built with, so that none is written down here. */
function versions({ root }: Source, ...names: string[]): Record<string, string> {
  const all = json(join(root, "package.json")).devDependencies as Record<string, string>
  return Object.fromEntries(names.map((name) => [name, all[name] as string]))
}

/** Installs these in a folder, and gives the list of what is there then. */
function install(source: Source, place: string, dependencies: object, devDependencies = {}): string[] {
  const manifest = { name: "outside", private: true, type: "module", dependencies, devDependencies }
  write(place, "package.json", JSON.stringify(manifest, null, 2))
  cpSync(join(source.root, "bunfig.toml"), join(place, "bunfig.toml"))
  // `bun test` loads what these settings name, so it has to stand here too. An older tag names nothing.
  const settings = Bun.TOML.parse(readFileSync(join(place, "bunfig.toml"), "utf8"))
  const { test } = settings as { test?: { preload?: string[] } }
  for (const file of test?.preload ?? []) cpSync(join(source.root, file), join(place, file))
  // A tag has to come from where it stands now, and not from what Bun kept of an earlier one.
  const env = source.git && { BUN_INSTALL_CACHE_DIR: join(place, "..", "cache of bun") }
  step([BUN, "install"], place, env)
  const list = fromBun(step([BUN, "pm", "ls", "--all"], place, env))
  if (!(KIT in dependencies)) return list
  // Bun lists the address that the kit came from in place of its version.
  const { version } = json(join(place, "node_modules", KIT, "package.json")) as { version: string }
  return list.map((entry) => (entry.startsWith(`${KIT} `) ? `${KIT} ${version}` : entry))
}

/**
 * What the kit brings to a package that has nothing. What an application has already, such as Vite or a
 * package that Svelte needs, does not show in its list when the kit asks for it too. So the Svelte that the
 * kit may ask for is an empty package here.
 */
export function alone(source: Source, folder: string): Comparison {
  const empty = join(folder, "..", "empty svelte")
  write(empty, "package.json", JSON.stringify({ name: "svelte", version: versions(source, "svelte").svelte }))
  const svelte = `file:${empty}`
  return {
    what: "a package that has only a Svelte without needs of its own",
    without: install(source, `${folder} with nothing`, { svelte }),
    with: install(source, `${folder} with the kit alone`, { svelte, [KIT]: source.svelte }),
    adds: [`${KIT} ${source.version}`],
  }
}

export function web({ source, sources, folder, say }: Job): Built {
  const has = versions(source, "svelte")
  const tools = versions(source, ...TOOLS)

  say("installs, reads the types, builds, and presses the Button in Chromium")
  cpSync(sources, folder, { recursive: true })
  const list = install(source, folder, { ...has, [KIT]: source.svelte }, tools)
  step([BUN, "x", "svelte-check", "--fail-on-warnings"], folder)
  step([BUN, "x", "vite", "build"], folder)
  step([BUN, "test", "./press.ts"], folder)

  return {
    open: "bun x vite preview --open",
    comparisons: [
      {
        what: "the application",
        without: install(source, `${folder} without the kit`, has, tools),
        with: list,
        adds: [`${KIT} ${source.version}`],
      },
      alone(source, folder),
    ],
  }
}
