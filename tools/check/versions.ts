// versions.json, read once. Every check and every workflow reads the exact versions from there.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { Tool, Versions } from "./types"

export const VERSIONS_FILE = "versions.json"

/**
 * The versions of versions.json, with every field the checks need.
 * It throws when the file is missing or a field is: a check without its version would pass a tool
 * of any version, which is the one thing versions.json exists to stop.
 */
export function readVersions(root: string): Versions {
  const place = join(root, VERSIONS_FILE)
  let read: unknown
  try {
    read = JSON.parse(readFileSync(place, "utf8")) as unknown
  } catch (error) {
    throw new Error(
      `${VERSIONS_FILE} cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
  const named = read as Partial<Versions>
  for (const field of ["bun", "flutter", "dart", "rust", "playwright"] as const) {
    if (typeof named[field] !== "string") throw new Error(`${VERSIONS_FILE} names no version of ${field}`)
  }
  if (typeof named.browsers !== "object" || named.browsers === null) {
    throw new Error(`${VERSIONS_FILE} names no browsers of Playwright`)
  }
  if (typeof named.svelte?.oldest !== "string" || typeof named.svelte?.newest !== "string") {
    throw new Error(`${VERSIONS_FILE} names no oldest and newest Svelte`)
  }
  readTools(named.tools)
  return named as Versions
}

/** Throws for a tool without a version, or with a file without its name or its SHA-256. */
function readTools(tools: unknown): void {
  if (typeof tools !== "object" || tools === null) throw new Error(`${VERSIONS_FILE} names no tools`)
  for (const [tool, entry] of Object.entries(tools as Record<string, Partial<Tool> | null>)) {
    if (!entry?.version) throw new Error(`${VERSIONS_FILE} names no version of ${tool}`)
    const files = Object.entries(entry.files ?? {})
    if (files.length === 0) throw new Error(`${VERSIONS_FILE} names no file of ${tool}`)
    for (const [system, file] of files) {
      if (!file?.name) throw new Error(`${VERSIONS_FILE} names no file of ${tool} for ${system}`)
      if (!/^[0-9a-f]{64}$/.test(file.sha256 ?? "")) {
        throw new Error(`${VERSIONS_FILE} names no SHA-256 of ${tool} for ${system}`)
      }
    }
  }
}
