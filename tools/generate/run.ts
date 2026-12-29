// The entrance of the generator, without the process around it.
// It reads the tokens, asks every rule, and writes every file a writer gives.
// While a rule returns an entry, no file is written.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { readTokens } from "./tokens"
import type { GenerateInput, GeneratedFile, Refusal, Rule, Writer } from "./types"

export const REPOSITORY_ROOT = resolve(import.meta.dir, "..", "..")

export type GenerateOptions = {
  /** The root of the repository to read and write. */
  root?: string
  /** The folder that holds tokens/ and vectors/. */
  designRoot?: string
  /** Where the writers stand. One file each, exporting write(). */
  writersDir?: string
  /** Where the rules stand. One file each, exporting refuse(). */
  rulesDir?: string
  log?: (line: string) => void
  warn?: (line: string) => void
}

export type GenerateResult = { code: number; changed: string[]; refusals: Refusal[] }

/**
 * Every module of a folder, in the order of the file names. Tests are not modules of it.
 * A folder that does not stand holds no module: git records no empty folder, so a fresh clone
 * has no `rules/` until the first rule lands.
 */
async function modulesOf<T>(folder: string): Promise<{ file: string; module: T }[]> {
  const names = (existsSync(folder) ? readdirSync(folder) : [])
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .sort()
  const modules = []
  for (const name of names) {
    modules.push({ file: name, module: (await import(pathToFileURL(join(folder, name)).href)) as T })
  }
  return modules
}

/**
 * What `bun run generate` would write, without writing anything. The check for generated files
 * reads it and compares the bytes, so the generator stays the one source of what belongs there.
 * While a rule returns an entry, there are no files: the run would write nothing.
 */
export async function plan(
  options: GenerateOptions = {},
): Promise<{ files: GeneratedFile[]; refusals: Refusal[] }> {
  const root = options.root ?? REPOSITORY_ROOT
  const input: GenerateInput = {
    root,
    tokens: readTokens(options.designRoot ?? join(root, "design")),
  }

  const refusals: Refusal[] = []
  for (const { file, module } of await modulesOf<Rule>(options.rulesDir ?? join(import.meta.dir, "rules"))) {
    if (typeof module.refuse !== "function") throw new Error(`the rule ${file} exports no refuse()`)
    refusals.push(...module.refuse(input))
  }
  if (refusals.length > 0) return { files: [], refusals }

  const files: GeneratedFile[] = []
  for (const { file, module } of await modulesOf<Writer>(
    options.writersDir ?? join(import.meta.dir, "writers"),
  )) {
    if (typeof module.write !== "function") throw new Error(`the writer ${file} exports no write()`)
    files.push(...module.write(input))
  }
  return { files, refusals }
}

export async function generate(options: GenerateOptions = {}): Promise<GenerateResult> {
  const root = options.root ?? REPOSITORY_ROOT
  const log = options.log ?? ((line: string) => console.log(line))
  const warn = options.warn ?? ((line: string) => console.error(line))

  const { files, refusals } = await plan(options)
  if (refusals.length > 0) {
    warn("bun run generate wrote nothing:")
    for (const refusal of refusals) warn(`  ${refusal.place}: ${refusal.reason}`)
    return { code: 1, changed: [], refusals }
  }

  const changed: string[] = []
  for (const file of files) {
    const place = join(root, file.path)
    let standing: string | undefined
    try {
      standing = readFileSync(place, "utf8")
    } catch {
      standing = undefined
    }
    if (standing === file.content) continue
    mkdirSync(dirname(place), { recursive: true })
    writeFileSync(place, file.content)
    changed.push(file.path)
  }

  for (const path of changed) log(`  ${path}`)
  log(
    changed.length === 0
      ? `${files.length} files, none changed.`
      : `${changed.length} of ${files.length} files changed.`,
  )
  return { code: 0, changed, refusals: [] }
}
