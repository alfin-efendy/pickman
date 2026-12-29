#!/usr/bin/env bun
// Starts the platform of `bun run pictures`, as a process of its own, on the system it draws on:
//   bun tools/pictures/one.ts <platform> <folder> <scale> [page...]

import { join } from "node:path"
import { pathToFileURL } from "node:url"

/**
 * Makes the pictures of these pages, or of every page when there are none, and writes them below
 * `folder` as <page>/<example>.<mode>.png. A page the gallery does not have makes no picture.
 */
export type Make = (pages: string[], folder: string, scale: number) => void | Promise<void>

const [platform, folder, scale, ...pages] = process.argv.slice(2) as [string, string, string, ...string[]]
const { make } = (await import(pathToFileURL(join(import.meta.dir, `${platform}.ts`)).href)) as {
  make?: Make
}
if (typeof make !== "function") throw new Error(`tools/pictures/${platform}.ts exports no make()`)
await make(pages, folder, Number(scale))
process.exit(0)
