import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { DESIGN_ROOT } from "../generate/tokens"
import { COMPONENTS } from "./names"
import { sections } from "./sections"
import { trial } from "./test/trial"
import type { Contract, Platform } from "./types"

const places: string[] = []
afterEach(() => {
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
})

/** What git makes of one file that two branches changed. */
function merge(base: string, ours: string, theirs: string): { conflicts: number | null; text: string } {
  const place = mkdtempSync(join(tmpdir(), "pickman-merge-"))
  places.push(place)
  const files = { base, ours, theirs }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(place, name), text)
  const ran = Bun.spawnSync(["git", "merge-file", "-p", "ours", "base", "theirs"], { cwd: place })
  return { conflicts: ran.exitCode, text: new TextDecoder().decode(ran.stdout) }
}

const contract = (name: string, ...built: Platform[]): Contract =>
  trial((c) => {
    c.name = name
    for (const platform of built) c.platforms[platform] = true
  }) as Contract

const list = (...contracts: Contract[]) =>
  sections("web", (built) => `export { ${built.name} } from "./${built.name}"`, { contracts })

describe("a list with one section for each name", () => {
  test("holds a first and a last line for each of the 26, in their order", () => {
    const lines = list().split("\n")
    expect(lines.filter((line) => line.startsWith("// end of "))).toEqual(
      COMPONENTS.map((component) => `// end of ${component.title}`),
    )
    expect(lines.filter((line) => line === "// not built yet")).toHaveLength(26)
  })

  test("a built component stands between its two lines, and the others are not built yet", () => {
    const text = list(contract("Button", "web"), contract("Card", "flutter"))
    expect(text).toContain('// Button\nexport { Button } from "./Button"\n// end of Button\n')
    expect(text).toContain("// Card\n// not built yet\n// end of Card\n")
    expect(text).toContain("// Dropdown Menu\n// not built yet\n// end of Dropdown Menu\n")
  })

  test("the lines are comments of the language that the writer names", () => {
    const text = sections("web", () => "<Button />", {
      contracts: [contract("Button", "web")],
      comment: (words) => `<!-- ${words} -->`,
    })
    expect(text).toContain("<!-- Button -->\n<Button />\n<!-- end of Button -->\n")
    expect(text).toContain("<!-- not built yet -->")
  })

  test("a branch that only adds a contract changes no list", () => {
    expect(list(contract("Button", "web"), contract("Card"))).toBe(list(contract("Button", "web")))
  })
})

describe("two branches side by side", () => {
  test("turn on two neighbouring components, and git merges both", () => {
    const merged = merge(
      list(contract("Badge"), contract("Button")),
      list(contract("Badge", "web"), contract("Button")),
      list(contract("Badge"), contract("Button", "web")),
    )
    expect(merged.conflicts).toBe(0)
    expect(merged.text).toBe(list(contract("Badge", "web"), contract("Button", "web")))
    for (const name of ["Badge", "Button"]) expect(merged.text).toContain(`export { ${name} } from`)
  })

  test("turn on two platforms of one contract, and git merges both", () => {
    for (const file of readdirSync(join(DESIGN_ROOT, "components"))) {
      const now = readFileSync(join(DESIGN_ROOT, "components", file), "utf8")
      const turn = (text: string, platform: Platform, to: string) =>
        text.replace(new RegExp(`^( {4}"${platform}": )[^\\n]*?(,?)$`, "m"), `$1${to}$2`)
      const base = (["web", "flutter", "egui"] as const).reduce(
        (text, platform) => turn(text, platform, '"Not built yet."'),
        now,
      )
      for (const [one, other] of [
        ["web", "flutter"],
        ["flutter", "egui"],
      ] as const) {
        const merged = merge(base, turn(base, one, "true"), turn(base, other, "true"))
        expect({ file, conflicts: merged.conflicts }).toEqual({ file, conflicts: 0 })
        const platforms = (JSON.parse(merged.text) as Contract).platforms
        expect([platforms[one], platforms[other]]).toEqual([true, true])
      }
    }
    expect(readdirSync(join(DESIGN_ROOT, "components")).length).toBeGreaterThan(0)
  })

  test("every contract has one line for each platform, with an empty line between them", () => {
    const files = readdirSync(join(DESIGN_ROOT, "components"))
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect({ file, text: readFileSync(join(DESIGN_ROOT, "components", file), "utf8") }).toEqual({
        file,
        text: expect.stringMatching(
          /\n {2}"platforms": \{\n {4}"web": [^\n]+,\n\n {4}"flutter": [^\n]+,\n\n {4}"egui": [^\n]+\n {2}\},\n/,
        ) as unknown as string,
      })
    }
  })
})
