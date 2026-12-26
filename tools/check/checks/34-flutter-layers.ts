// The Flutter package: its imports point from a later layer to an earlier one, no component leads
// back to itself, and an application gets the Flutter SDK and nothing more, without Material and
// Cupertino. A test may import every layer and every tool, but neither of those two. The gallery is
// not looked at.

import { existsSync, readFileSync } from "node:fs"
import { join, posix } from "node:path"

import { importsOfDart } from "../imports"
import { circles, unitOf, wrongWay } from "../layers"
import type { Import } from "../layers"
import { tracked } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "flutter"

const PACKAGE = "flutter/pickman"
const NAME = "pickman"
const LIBRARY = `${PACKAGE}/lib/`

const MAY = "It may pull in only the Flutter SDK."

/** What the manifest asks an application to take along, beside Flutter from the SDK. */
function dependencies(text: string): Failure[] {
  const manifest = Bun.YAML.parse(text) as { dependencies?: Record<string, unknown> | null }
  return Object.entries(manifest.dependencies ?? {})
    .filter(([name, from]) => name !== "flutter" || (from as { sdk?: string } | null)?.sdk !== "flutter")
    .map(([name]) => ({
      place: `${PACKAGE}/pubspec.yaml`,
      reason: `${NAME} depends on \`${name}\`. ${MAY}`,
    }))
}

/** The segments below lib/, or below lib/src/ where the layers stand. */
const below = (path: string) =>
  unitOf(
    path
      .slice(LIBRARY.length)
      .replace(/^src\//, "")
      .split("/"),
  )

export function run(input: CheckInput): CheckResult {
  const manifest = join(input.root, ...PACKAGE.split("/"), "pubspec.yaml")
  if (!existsSync(manifest)) return { failures: [], notes: [`${PACKAGE} holds no package to look at`] }
  const failures = dependencies(readFileSync(manifest, "utf8"))

  const inside: Import[] = []
  const files = tracked(input.root).filter((path) => path.startsWith(`${PACKAGE}/`) && path.endsWith(".dart"))
  for (const file of files) {
    const place = join(input.root, ...file.split("/"))
    if (!existsSync(place)) continue // Removed here, and still in the index of git.
    const isTest = !file.startsWith(LIBRARY) || file.endsWith("_test.dart")
    for (const { path: written, line } of importsOfDart(readFileSync(place, "utf8"))) {
      const fail = (reason: string) =>
        failures.push({ place: `${file}:${line}`, reason: `imports \`${written}\`${reason}` })
      if (/^package:flutter\/(src\/)?(material|cupertino)\b/.test(written)) {
        fail(`: ${NAME} uses neither Material nor Cupertino`)
        continue
      }
      if (isTest || /^(dart:|package:flutter\/)/.test(written)) continue
      let target: string
      if (written.startsWith(`package:${NAME}/`)) {
        target = `${LIBRARY}${written.slice(`package:${NAME}/`.length)}`
      } else if (/^[a-z]+:/.test(written)) {
        fail(`, which ${NAME} does not have. ${MAY}`)
        continue
      } else target = posix.join(posix.dirname(file), written)
      if (target.startsWith(LIBRARY))
        inside.push({ file, line, written, from: below(file), to: below(target) })
      else fail(`, which lies outside ${PACKAGE}/lib`)
    }
  }
  return { failures: [...failures, ...wrongWay(inside), ...circles(inside)], notes: [] }
}
