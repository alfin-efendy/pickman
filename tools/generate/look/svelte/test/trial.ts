// What the tests of the Svelte writer share: contracts in a design folder of their own, the files
// the writer makes of them, and a copy of the web packages that holds those files. The browser tests
// in web/gallery/tests/ use it too, so nothing here asks Bun where it stands.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { componentNamed } from "../../../../contracts/names"
import { beside } from "../../../../contracts/test/trial"
import type { Contract } from "../../../../contracts/types"
import { readTokens } from "../../../tokens"
import { write } from "../../../writers/look-svelte"

export const ROOT = fileURLToPath(new URL("../../../../../", import.meta.url))
export const LIBRARY = "web/svelte/src"
export const EVERY_OPTION = "web/gallery/src/every-option.svelte"

const parsed = (path: string) => JSON.parse(readFileSync(join(ROOT, path), "utf8"))

const webIs = (web: true | string, contract: Contract): Contract => ({
  ...contract,
  platforms: { ...contract.platforms, web },
})

/** Every contract of design/components/. */
const standing = (): Contract[] =>
  readdirSync(join(ROOT, "design", "components"))
    .filter((file) => file.endsWith(".json"))
    .map((file) => parsed(`design/components/${file}`))

/**
 * The contract that uses every form of the schema. A design folder holds only the 26 names, so it
 * takes the one of a component that has the option `multiple` as well.
 */
export const everyForm = (): Contract => ({
  ...parsed("tools/contracts/test/every-form.json"),
  name: "ToggleGroup",
})

/** Every contract of design/components/, turned on for the web. */
export const kit = (): Contract[] => standing().map((contract) => webIs(true, contract))

/** One contract of design/components/, turned on for the web. */
export const contractOf = (name: string): Contract =>
  webIs(true, parsed(`design/components/${componentNamed(name)!.file}.json`))

/** The files of design/components/ with nothing turned on, for a copy that holds no component. */
export const unbuilt = (): Record<string, string> =>
  Object.fromEntries(
    standing().map((contract) => [
      `design/components/${componentNamed(contract.name)!.file}.json`,
      JSON.stringify(webIs("Not built yet.", contract)),
    ]),
  )

/** A small contract for whatever the one with every form does not hold. */
export const small = (name: string, more: Partial<Contract>): Contract => ({
  name,
  use: "Stands in for a component.",
  platforms: { web: true, flutter: "Not built yet.", egui: "Not built yet." },
  options: { label: { type: "string", required: true } },
  parts: { control: {} },
  access: { role: "button" },
  cases: [{ it: "is announced", do: [], expect: { access: { role: "button" } } }],
  ...more,
})

/**
 * The files the writer makes of these contracts, by their path. Those of the kit stand beside them,
 * not built, because a fixture may name a part of theirs.
 */
export function written(contracts: Contract[]): Record<string, string> {
  const root = mkdtempSync(join(tmpdir(), "pickman-look-"))
  try {
    const design = join(root, "design")
    mkdirSync(join(design, "components"), { recursive: true })
    for (const part of ["tokens", "component.schema.json"])
      cpSync(join(ROOT, "design", part), join(design, part), { recursive: true })
    const save = (contract: Contract) =>
      writeFileSync(
        join(design, "components", `${componentNamed(contract.name)!.file}.json`),
        JSON.stringify(contract),
      )
    for (const contract of standing()) save(webIs("Not built yet.", beside(contract)))
    for (const contract of contracts) save(contract)
    const files = write({ root, tokens: readTokens(design) })
    return Object.fromEntries(files.map(({ path, content }) => [path, content]))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** One file that the writer makes of a contract. */
export const lookOf = (contract: Contract, file: "look.ts" | "look.css"): string =>
  written([contract])[`${LIBRARY}/${componentNamed(contract.name)!.file}/${file}`] ?? ""
