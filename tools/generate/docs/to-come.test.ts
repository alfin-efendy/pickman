// The pages of components whose contracts nobody has written yet, from the trial contracts in test/.
// The three first contracts have no content, no role that depends on an option and no entries, so a
// page that is right for them says little about these.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { ROOT } from "../../check/sandbox"
import { readContracts } from "../../contracts/read"
import type { Contract } from "../../contracts/types"
import { readTokens } from "../tokens"
import { write } from "../writers/docs"
import { headings, SECTIONS, widths } from "./test/read-page"
import { TO_COME } from "./test/to-come"

const root = mkdtempSync(join(tmpdir(), "pickman-to-come-"))
let pages: Map<string, string>
let contracts: Map<string, Contract>

beforeAll(() => {
  for (const part of ["tokens", "component.schema.json"])
    cpSync(join(ROOT, "design", part), join(root, "design", part), { recursive: true })
  mkdirSync(join(root, "design", "components"))
  for (const [file, contract] of Object.entries(TO_COME))
    writeFileSync(join(root, "design", "components", `${file}.json`), JSON.stringify(contract))
  const files = write({ root, tokens: readTokens(join(root, "design")) })
  pages = new Map(files.map(({ path, content }) => [path, content]))
  contracts = new Map(readContracts(join(root, "design")).map((contract) => [contract.name, contract]))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

const pageOf = (file: string) => pages.get(`docs/components/${file}.md`) ?? `there is no page ${file}`

describe("the page of a component to come", () => {
  test("has every section and sound tables", () => {
    expect(contracts.size).toBe(10)
    for (const file of Object.keys(TO_COME)) {
      const text = pageOf(file)
      expect({ file, sections: headings(text, 2) }).toEqual({ file, sections: SECTIONS })
      expect({ file, broken: widths(text).filter((each) => each.length !== 1) }).toEqual({ file, broken: [] })
      expect({ file, garbled: /undefined|\[object|NaN/.exec(text)?.[0] }).toEqual({
        file,
        garbled: undefined,
      })
    }
  })
})
