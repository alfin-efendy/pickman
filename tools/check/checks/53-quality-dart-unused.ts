// Unused Dart: a file of the product code that no product code imports, and a declaration at the top
// of a file that no product code uses, fail. dart_code_linter finds both. What pickman.dart exports is
// used, because an application may call it. A finding is accepted, with the reason, by
// `// ignore: unused-code` above a declaration, and by `// ignore_for_file: unused-files` in a file.

import { readFileSync } from "node:fs"
import { join, posix } from "node:path"

import { withDartLinter } from "../../quality/dart-linter"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "quality"

const LIBRARY = "flutter/pickman/lib/pickman.dart"
const ACCEPT = 'Remove it, or accept it as "The part quality" in AGENTS.md says.'

type Path = { path: string }
type UnusedFiles = { unusedFiles: Path[] }
type UnusedCode = {
  unusedCode: (Path & {
    issues: { declarationName: string; declarationType: string; line: number }[]
  })[]
}

/** Whether an export lets a name through. */
type Lets = (name: string) => boolean

/**
 * Which files the library exports, each with the names of it that an application sees. The tool takes
 * a whole file for exported, or none of it, and not what `show` and `hide` say.
 */
function exported(root: string): (file: string, name: string) => boolean {
  const seen = new Map<string, Lets[]>()
  const visit = (file: string, lets: Lets) => {
    seen.set(file, [...(seen.get(file) ?? []), lets])
    const text = readFileSync(join(root, file), "utf8")
    for (const [, kind, uri, rest] of text.matchAll(/^(export|part) '([^':]+)'([^;]*);/gm)) {
      const words = rest!.trim().split(/[\s,]+/)
      const listed = new Set(words.slice(1))
      const through: Lets =
        words[0] === "show"
          ? (name) => lets(name) && listed.has(name)
          : words[0] === "hide"
            ? (name) => lets(name) && !listed.has(name)
            : lets
      visit(posix.join(posix.dirname(file), uri!), kind === "part" ? lets : through)
    }
  }
  visit(LIBRARY, () => true)
  return (file, name) => !name.startsWith("_") && (seen.get(file)?.some((lets) => lets(name)) ?? false)
}

export function run(input: CheckInput): CheckResult {
  return withDartLinter(input, ({ files, ask }) => {
    const product = new Set(files)
    const ofProduct = <T extends Path>(found: T[]) =>
      found
        .map((one) => ({ ...one, path: one.path.replaceAll("\\", "/") }))
        .filter(({ path }) => product.has(path))
    const isExported = exported(input.root)

    const lonely = ofProduct(ask<UnusedFiles>("check-unused-files")?.unusedFiles ?? []).map(
      ({ path }): Failure => ({ place: path, reason: `no product code uses this file. ${ACCEPT}` }),
    )
    // With --monorepo the tool takes no export for a use, and the names that are exported go here.
    const unused = ofProduct(ask<UnusedCode>("check-unused-code --monorepo")?.unusedCode ?? []).flatMap(
      ({ path, issues }) =>
        issues
          .filter(({ declarationName }) => !isExported(path, declarationName))
          .map(({ declarationName, declarationType, line }) => ({
            place: `${path}:${line}`,
            reason: `\`${declarationName}\`, a ${declarationType}, is used by no product code. ${ACCEPT}`,
          })),
    )
    return [...lonely, ...unused]
  })
}
