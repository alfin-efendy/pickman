import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { colors } from "../tokens/values"
import { accents, variables } from "./variables"

const stylesheet = readFileSync(join(import.meta.dir, "..", "tokens", "tokens.css"), "utf8")

/** What the stylesheet of the tokens gives each variable. */
const ofTheKit = Object.fromEntries(
  [...stylesheet.matchAll(/^\s*(--pm-[a-z0-9-]+): (.+);$/gm)].map((match) => [match[1]!, match[2]!]),
)

const changedIn = (got: Record<string, string>) =>
  Object.keys(got)
    .filter((name) => got[name] !== ofTheKit[name])
    .sort()

describe("the variables of the theme", () => {
  test("without an accent or fonts of the application, they are those of the tokens", () => {
    expect(variables(accents()(undefined))).toEqual(ofTheKit)
  })

  test("an accent for both modes fills with exactly this colour and has black text on it", () => {
    const got = variables(accents()("#0285f7"))
    expect(got["--pm-color-primary-fill"]).toBe("#0285f7")
    expect(got["--pm-color-primary-on"]).toBe("#000000")
  })

  test("the whole family of the accent follows it, and so does the selection", () => {
    const got = variables(accents()("#0285f7"))
    expect(got["--pm-color-primary-tint"]).toBe("#0285f71a")
    expect(got["--pm-color-primary-tint-hover"]).toBe("#0285f729")
    expect(got["--pm-color-selection"]).toBe("#0285f740")
    expect(changedIn(got)).toEqual([
      "--pm-color-primary-fill",
      "--pm-color-primary-hover",
      "--pm-color-primary-on",
      "--pm-color-primary-outline",
      "--pm-color-primary-pressed",
      "--pm-color-primary-text",
      "--pm-color-primary-tint",
      "--pm-color-primary-tint-hover",
      "--pm-color-selection",
    ])
  })

  test("the selection is as strong as the token of its mode says", () => {
    const kit = {
      light: { ...colors.light, selection: "#17171766" },
      dark: { ...colors.dark, selection: "#f5f5f580" },
    }
    const got = variables(accents(kit)("#0285f7"))
    expect(got["--pm-color-selection"]).toBe("light-dark(#0285f766, #0285f780)")
  })

  test("of a pair, light and dark take one colour each", () => {
    const got = variables(accents()({ light: "#001f5b", dark: "#f9a300" }))
    expect(got["--pm-color-primary-fill"]).toBe("light-dark(#001f5b, #f9a300)")
    expect(got["--pm-color-primary-on"]).toBe("light-dark(#ffffff, #000000)")
  })

  test("another family for `sans` reaches every text style but `code`", () => {
    const got = variables(accents()(undefined), { sans: "Verdana" })
    const families = Object.keys(ofTheKit).filter((name) => /^--pm-text-.*-family$/.test(name))
    expect(changedIn(got)).toEqual(
      [...families.filter((name) => name !== "--pm-text-code-family"), "--pm-text-family-sans"].sort(),
    )
    expect(got["--pm-text-body-family"]).toBe("Verdana, system-ui, sans-serif")
  })

  test("another family for `mono` reaches `code` alone", () => {
    const got = variables(accents()(undefined), { mono: '"Fira Code"' })
    expect(changedIn(got)).toEqual(["--pm-text-code-family", "--pm-text-family-mono"])
    expect(got["--pm-text-code-family"]).toBe('"Fira Code", ui-monospace, monospace')
  })
})

describe("an accent that is none", () => {
  const told: string[] = []
  let warn: ReturnType<typeof spyOn>
  beforeEach(() => {
    warn = spyOn(console, "warn").mockImplementation((line: string) => void told.push(line))
  })
  afterEach(() => warn.mockRestore())

  test("leaves the last valid one, and one line is written, however often it happens", () => {
    const colorsFor = accents()
    const sky = colorsFor("#0285f7")
    expect(sky.light.primaryFill).toBe("#0285f7")
    for (const wrong of [
      "#0285f780",
      "#0288",
      "blueish",
      "",
      "#12345",
      "0285f7",
      { light: "#0285f7", dark: "#00000000" },
      { light: "#0285f7" } as { light: string; dark: string },
    ])
      expect({ wrong, got: colorsFor(wrong) }).toEqual({ wrong, got: sky })
    expect(told).toHaveLength(1)
    expect(told[0]).toStartWith("pickman: ")
    expect(told[0]).toContain("#0285f780")
  })

  test("at the start leaves the accent of the kit", () => {
    expect(accents()("blueish")).toEqual(colors)
  })

  test("a short form and an opaque one with its transparency written out are colours", () => {
    expect(accents()("#f00").light.primaryFill).toBe("#ff0000")
    expect(accents()("#0285f7ff").light.primaryFill).toBe("#0285f7")
  })
})
