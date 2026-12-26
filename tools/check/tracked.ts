// The files the check looks at: those that git tracks, never what lies loose in a working tree.
// Generated files and everything below design/ and docs/ are left as they are.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { GENERATED_BY } from "../generate/types"
import { start } from "./tool"

/** Folders whose files the formatting checks leave alone. */
export const LEFT_ALONE = ["design/", "docs/"]

/** Every file git tracks, with forward slashes, relative to the root. */
export function tracked(root: string): string[] {
  const ran = start(["git", "ls-files", "-z"], { cwd: root })
  if (ran.code !== 0)
    throw new Error(`git ls-files said ${ran.code === null ? "nothing" : ran.code}: ${ran.text.trim()}`)
  return ran.out
    .split("\0")
    .filter((path) => path.length > 0)
    .map((path) => path.replaceAll("\\", "/"))
}

/** A file written by `bun run generate` says so in its first line, in its own language's comment. */
export function isGenerated(root: string, path: string): boolean {
  try {
    const first = readFileSync(join(root, ...path.split("/")), "utf8").split("\n", 1)[0] ?? ""
    return first.includes(GENERATED_BY)
  } catch {
    return false
  }
}

/** The tracked files of these endings that no other tool owns. */
export function trackedOfKind(root: string, endings: string[]): string[] {
  return tracked(root).filter(
    (path) =>
      endings.some((ending) => path.endsWith(ending)) &&
      !LEFT_ALONE.some((folder) => path.startsWith(folder)) &&
      !isGenerated(root, path),
  )
}

/** Files in groups, so that no command line grows past what a system takes. */
export function inGroups(files: string[], many = 120): string[][] {
  const groups: string[][] = []
  for (let index = 0; index < files.length; index += many) groups.push(files.slice(index, index + many))
  return groups
}
