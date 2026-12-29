// The version of the kit: one number, which stands in the manifest of every package and in the lock
// files that name one.

import { readFileSync } from "node:fs"
import { join } from "node:path"

/** What stands in front of a version of the kit, in each file that has one. */
const PLACES: [string, RegExp][] = [
  ["package.json", /^ {2}"version": "/],
  ["web/svelte/package.json", /^ {2}"version": "/],
  ["web/gallery/package.json", /^ {2}"version": "/],
  ["bun.lock", /^ +"name": "@pickman\/[\w-]+",\n +"version": "/],
  ["flutter/pickman/pubspec.yaml", /^version: /],
  ["flutter/gallery/pubspec.yaml", /^version: /],
  ["flutter/gallery/pubspec.lock", /^ {2}pickman:\n(?: {4}.*\n)+? {4}version: "/],
  // The version of every crate, and what the crates ask of each other.
  ["rust/Cargo.toml", /^(?:version = "|pickman-[\w-]+ = \{ path = "[^"]+", version = ")/],
  ["rust/Cargo.lock", /^name = "pickman-[\w-]+"\nversion = "/],
]

/** Whether a release writes into that file. */
export const carriesVersion = (path: string) => PLACES.some(([place]) => place === path)

const NUMBER = "(?:0|[1-9][0-9]*)"
const WORD = `(?:${NUMBER}|[0-9]*[A-Za-z-][0-9A-Za-z-]*)`
const IS_VERSION = new RegExp(`^${NUMBER}[.]${NUMBER}[.]${NUMBER}(?:-${WORD}(?:[.]${WORD})*)?$`)

/** `0.1.0` or `0.1.0-try`. Not `0.1.0+1`: Cargo passes over what stands behind the plus, and Dart does not. */
export const isVersion = (text: string) => IS_VERSION.test(text)

/** The version that the repository carries now. */
export const presentVersion = (root: string): string =>
  (JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { version: string }).version

/** Each file that holds a version, by its path, as it reads with the new one. It writes nothing. */
export function withVersion(root: string, version: string): Map<string, string> {
  const present = presentVersion(root)
  return new Map(
    PLACES.map(([path, before]) => {
      let found = 0
      const text = readFileSync(join(root, ...path.split("/")), "utf8")
      const next = text.replace(
        new RegExp(`(${before.source})([^"\n]+)`, "gm"),
        (_, front: string, carried: string) => {
          if (carried !== present) throw new Error(`${path} carries ${carried}, and package.json ${present}`)
          found += 1
          return front + version
        },
      )
      if (found === 0) throw new Error(`no version of the kit was found in ${path}`)
      return [path, next]
    }),
  )
}
