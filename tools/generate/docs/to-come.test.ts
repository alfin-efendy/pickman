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
import { below, headings, rowOf, SECTIONS, widths } from "./test/read-page"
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

const statesOf = (file: string) => below(pageOf(file), 2, "States and keys")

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

  test("says where it has no role, and never takes none for the name of one", () => {
    const role = (file: string) => statesOf(file).split("\n")[0]
    expect(role("separator")).toBe(
      "- A screen reader announces it as `separator` (`decorative` is `false`). It has no name of its own. " +
        "It has no role while `decorative` is `true`.",
    )
    expect(role("badge")).toBe(
      "- A screen reader announces it as `status` (`live` is `true`), by its `label`. " +
        "It has no role while `live` is `false`.",
    )
    expect(role("typography")).toBe(
      "- A screen reader announces it as `heading` (with `level`), by its `text`. It has no role without `level`.",
    )
    // A part of several kinds says it beside the kind.
    expect(rowOf(statesOf("dropdown-menu"), "`row`")?.[1]).toContain(
      "<br>no role (`groupLabel`)<br>`separator` (`separator`)",
    )
    for (const file of Object.keys(TO_COME))
      expect({ file, none: statesOf(file).includes("`none`") }).toEqual({ file, none: false })
  })

  test("denies its states only where neither it nor a part of it has one", () => {
    const denied = (file: string) =>
      statesOf(file)
        .split("\n")
        .find((line) => /no state/.test(line))
    // The trigger of these two is expanded while the panel is open.
    for (const file of ["popover", "dropdown-menu"])
      expect({ file, denied: denied(file) }).toEqual({
        file,
        denied: "- It has no states of its own. Those of its parts stand in the table below.",
      })
    // The part of a Card with a role is its title, which has no state either.
    for (const file of ["card", "separator"])
      expect({ file, denied: denied(file) }).toEqual({ file, denied: "- It has no states." })
    expect(denied("select")).toBeUndefined()
  })

  test("speaks of one state as one", () => {
    expect(statesOf("badge")).toContain("- A screen reader announces the state busy.\n")
    expect(statesOf("tabs")).toContain("- Its look changes in the state hover.\n")
    expect(statesOf("select")).toContain(
      "- A screen reader announces the states expanded, disabled, busy and invalid.\n",
    )
  })

  test("gives each value of a movement its unit, and the share of the time behind it", () => {
    const values = (what: string) => rowOf(below(pageOf("select"), 2, "Motion"), `\`${what}\``)?.[2]
    expect(values("list.y")).toBe("0 px at 0%, 0 px at 40%, 8 px at 100%")
    expect(values("trigger.radius")).toBe("20 px at 0%, 0 px at 20%, 0 px at 40%, 20 px at 100%")
    expect(values("list.opacity")).toBe("0 at 0%, 1 at 12%, 1 at 100%")
    expect(values("list.height")).toBe("from 0 to 1 of its natural size")
  })
})
