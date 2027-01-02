// The files the check looks at: those that git tracks, never what lies loose in a working tree.
// Generated files and everything below design/ and docs/ are left as they are.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { GENERATED_BY } from "../generate/types"
import { start } from "./tool"
import type { CheckResult, Failure } from "./types"

/** Folders whose files the formatting checks leave alone. The third holds copies of the first. */
export const LEFT_ALONE = ["design/", "docs/", "flutter/gallery/assets/contracts/"]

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

/** What a tool says is wrong at one place of one file, or of the whole file, by its path from the root. */
export type Finding = { file: string; at?: string; reason: string }

/** What a tool said: its findings, and as failures whatever it said of no file at all. */
export type Reading = { findings: Finding[]; failures: Failure[] }

/**
 * A type check reads whatever lies below its folders, and the check answers only for what git
 * tracks. A finding in a tracked file is a failure; a file git does not track is one note, which
 * names the file and what stands first in it. What two tools say in the same words is listed once.
 */
export function byTracked(root: string, findings: Finding[]): CheckResult {
  if (findings.length === 0) return { failures: [], notes: [] }
  const ours = new Set(tracked(root))
  const failures = new Map<string, Failure>()
  const loose = new Map<string, Map<string, Failure>>()
  for (const { file, at, reason } of findings) {
    const failure = { place: at === undefined ? file : `${file}:${at}`, reason }
    const key = `${failure.place} ${reason}`
    if (ours.has(file)) failures.set(key, failure)
    else loose.set(file, (loose.get(file) ?? new Map<string, Failure>()).set(key, failure))
  }
  const notes = [...loose.values()].map((of) => {
    const [first, ...more] = [...of.values()] as [Failure, ...Failure[]]
    const rest = more.length === 0 ? "" : ` (and ${more.length} more in this file)`
    return `${first.place}, in a file that git does not track: ${first.reason}${rest}`
  })
  return { failures: [...failures.values()], notes }
}

/** Files in groups, so that no command line grows past what a system takes. */
export function inGroups(files: string[], many = 120): string[][] {
  const groups: string[][] = []
  for (let index = 0; index < files.length; index += many) groups.push(files.slice(index, index + many))
  return groups
}
