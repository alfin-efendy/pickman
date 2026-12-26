// The Svelte package: its imports point from a later layer to an earlier one, no component leads back
// to itself, and nothing but svelte, as a peer, reaches an application. A test file may import what it
// likes, and the gallery is not looked at.

import { existsSync, readFileSync } from "node:fs"
import { join, posix } from "node:path"

import { importsOfWeb } from "../imports"
import { circles, unitOf, wrongWay } from "../layers"
import type { Import } from "../layers"
import { tracked } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "web"

const PACKAGE = "web/svelte"
const NAME = "@pickman/svelte"
const SOURCES = `${PACKAGE}/src/`

const MAY = "It may pull in nothing; svelte is its one peer dependency."

type Manifest = Record<string, Record<string, string> | undefined>

/** What the manifest asks an application to install, beside svelte as a peer. */
function dependencies(manifest: Manifest): Failure[] {
  return ["dependencies", "optionalDependencies", "peerDependencies"].flatMap((field) =>
    Object.keys(manifest[field] ?? {})
      .filter((name) => !(field === "peerDependencies" && name === "svelte"))
      .map((name) => ({
        place: `${PACKAGE}/package.json`,
        reason: `${NAME} depends on \`${name}\`, under ${field}. ${MAY}`,
      })),
  )
}

const isSource = (path: string) =>
  path.startsWith(SOURCES) && /\.(ts|js|mjs|svelte|css)$/.test(path) && !/\.(test|spec)\.[^/]+$/.test(path)

export function run(input: CheckInput): CheckResult {
  const manifest = join(input.root, ...PACKAGE.split("/"), "package.json")
  if (!existsSync(manifest)) return { failures: [], notes: [`${PACKAGE} holds no package to look at`] }
  const failures = dependencies(JSON.parse(readFileSync(manifest, "utf8")) as Manifest)

  const inside: Import[] = []
  for (const file of tracked(input.root).filter(isSource)) {
    const place = join(input.root, ...file.split("/"))
    if (!existsSync(place)) continue // Removed here, and still in the index of git.
    for (const { path: written, line } of importsOfWeb(file, readFileSync(place, "utf8"))) {
      const fail = (reason: string) =>
        failures.push({ place: `${file}:${line}`, reason: `imports \`${written}\`${reason}` })
      const path = written.replace(/[?#].*$/, "")
      let target: string
      if (path.startsWith(".")) target = posix.join(posix.dirname(file), path)
      else if (path.startsWith(`${NAME}/`)) target = `${SOURCES}${path.slice(NAME.length + 1)}`
      else {
        if (!/^svelte(\/|$)/.test(path)) fail(`, which ${NAME} does not have. ${MAY}`)
        continue
      }
      if (!`${target}/`.startsWith(`${PACKAGE}/`)) fail(`, which lies outside ${PACKAGE}`)
      if (!`${target}/`.startsWith(SOURCES)) continue
      const below = (whole: string) => unitOf(whole.slice(SOURCES.length).split("/").filter(Boolean))
      inside.push({ file, line, written, from: below(file), to: below(target) })
    }
  }
  return { failures: [...failures, ...wrongWay(inside), ...circles(inside)], notes: [] }
}
