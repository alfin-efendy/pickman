import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const agents = () =>
  existsSync(join(ROOT, "AGENTS.md")) ? readFileSync(join(ROOT, "AGENTS.md"), "utf8") : ""

describe("AGENTS.md", () => {
  test("holds the commands of the repository", () => {
    const text = agents()
    for (const command of [
      "bun run generate",
      "bun run check",
      "bun run gallery",
      "bun run pictures",
      "bun run compare",
      "bun run release",
    ]) {
      expect({ command, named: text.includes(command) }).toEqual({ command, named: true })
    }
  })

  test("names the input a writer and a rule of the generator are called with", () => {
    const text = agents()
    for (const part of ["GenerateInput", "tools/generate/types.ts", "{ root, tokens }"]) {
      expect({ part, named: text.includes(part) }).toEqual({ part, named: true })
    }
  })

  test("names what a check of bun run check is, and where the versions stand", () => {
    const text = agents()
    for (const part of [
      "tools/check/checks/",
      "{ root, versions }",
      "tools/check/types.ts",
      "{ failures: [{ place, reason }], notes: [text] }",
      "versions.json",
    ]) {
      expect({ part, named: text.includes(part) }).toEqual({ part, named: true })
    }
  })

  test("names the five parts of the check", () => {
    const text = agents()
    for (const part of ["design", "web", "flutter", "rust", "quality"]) {
      expect({ part, named: text.includes(`\`${part}\``) }).toEqual({ part, named: true })
    }
  })

  test("says how one check runs alone", () => {
    expect(agents()).toContain("bun run check --only <check>")
  })

  test("says where a browser test stands, what it is called and which runner starts it", () => {
    const text = agents()
    for (const part of ["web/gallery/tests/", "*.spec.ts", "@playwright/test", "bun:test", "bunfig.toml"]) {
      expect({ part, named: text.includes(part) }).toEqual({ part, named: true })
    }
  })

  test("names the seam of the commands and of the gallery", () => {
    const text = agents()
    for (const seam of [
      "tools/commands/",
      "start(args)",
      "tools/gallery/<platform>.ts",
      "open(page, choices)",
    ]) {
      expect({ seam, named: text.includes(seam) }).toEqual({ seam, named: true })
    }
  })

  test("holds the three layers and the direction of an import", () => {
    const text = agents()
    for (const layer of ["values", "behaviour", "components"]) {
      expect({ layer, named: text.includes(layer) }).toEqual({ layer, named: true })
    }
  })

  test("holds the rules for names", () => {
    const text = agents()
    for (const name of [
      "--pm-color-primary-text",
      "PmColors.light.primaryText",
      "Colors::LIGHT.primary_text",
    ]) {
      expect({ name, named: text.includes(name) }).toEqual({ name, named: true })
    }
  })

  test("holds the language rule", () => {
    expect(agents()).toContain("British English")
    expect(agents()).toContain("American English")
  })

  test("holds the rule that two worktrees never share a Cargo target folder", () => {
    expect(agents()).toMatch(/worktree[\s\S]{0,200}target/)
  })

  test("holds the two rules about merging and the one about sources", () => {
    const text = agents()
    expect(text).toMatch(/after taking in another branch[\s\S]{0,120}bun run generate/i)
    expect(text).toMatch(/never mend a conflict in a generated file by hand/i)
    expect(text).toMatch(/names that project in its first lines/i)
  })
})
