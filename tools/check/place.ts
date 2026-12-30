// Where a finding stands, as every check names it: relative to the root, with forward slashes.
// A tool writes a path the way its system does: relative to the folder it ran in or whole, and on
// Windows with backslashes, with doubled ones, or with the \\?\ that lifts the limit on its length.

import { posix } from "node:path"

const slashes = (path: string) => path.replace(/^\\\\\?\\/, "").replace(/\\+/g, "/")

/** A path from the root of a system: /home/... on Linux, C:/... on Windows. */
export const isWhole = (path: string) => /^(\/|[A-Za-z]:\/)/.test(slashes(path))

/**
 * The path a tool wrote, relative to the root. `folder` is where the tool ran, for a path that is
 * relative itself. A whole path outside the root stays whole.
 */
export function placeIn(root: string, path: string, folder = ""): string {
  const written = slashes(path)
  if (!isWhole(written)) return posix.join(folder, written)
  const base = `${slashes(root).replace(/\/$/, "")}/`
  // Windows does not tell C: from c:, and its tools write either.
  const same = (text: string) => (/^[A-Za-z]:/.test(base) ? text.toLowerCase() : text)
  return same(written).startsWith(same(base)) ? written.slice(base.length) : written
}

/** A text in which every whole path below the root is written relative to it, also one as an address. */
export function placesIn(root: string, text: string): string {
  const base = slashes(root).replace(/\/$/, "").split("/").map(RegExp.escape).join("[\\\\/]+")
  const flags = /^[A-Za-z]:/.test(root) ? "gi" : "g"
  const below = new RegExp(`(?:file:/{2,3})?(?<![\\w.-])(${base}[\\\\/][^\\s'"]*)`, flags)
  return text.replace(below, (_, path: string) => placeIn(root, path))
}
