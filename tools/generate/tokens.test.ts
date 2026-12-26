import { describe, expect, test } from "bun:test"

import { formatColor, parseColor } from "../../web/svelte/src/behavior/accent"
import { readTokens, type ColorValue, type ShadowValue, type Token } from "./tokens"

const tokens = readTokens()

const token = (name: string): Token => {
  const found = tokens.get(name)
  if (!found)
    throw new Error(`no token ${name}: the file holds ${[...tokens.keys()].slice(0, 8).join(", ")} …`)
  return found
}

const hex = (name: string, mode: "light" | "dark") => formatColor(token(name)[mode] as ColorValue)

describe("readTokens", () => {
  test("gives a token by its name, with its type and both values", () => {
    expect(token("space.s4")).toMatchObject({
      name: "space.s4",
      group: "space",
      type: "dimension",
      light: 4,
      dark: 4,
    })
  })

  test("reads the colours of light and of dark from their own files", () => {
    expect(hex("color.background", "light")).toBe("#fcfcfc")
    expect(hex("color.background", "dark")).toBe("#151515")
  })

  test("writes an alpha as 8 bits, as the front matter of DESIGN.md does", () => {
    expect(hex("color.border", "light")).toBe("#0b0b0b0f")
    expect(hex("color.border", "dark")).toBe("#ffffff0d")
    expect(hex("color.hover", "light")).toBe("#0b0b0b12")
    expect(hex("color.pressed", "light")).toBe("#0b0b0b1a")
    expect(hex("color.scrim", "light")).toBe("#00000066")
  })

  test("a reference inside a token file is read as its value", () => {
    expect(token("text.display.family").light).toEqual(["Inter", "system-ui", "sans-serif"])
    expect(token("text.code.family").light).toEqual(["JetBrains Mono", "ui-monospace", "monospace"])
  })

  test("light and dark hold the same names", () => {
    const missing = [...tokens.values()].filter((t) => t.light === undefined || t.dark === undefined)
    expect(missing.map((t) => t.name)).toEqual([])
  })

  test("the four families are complete, in one order", () => {
    const roles = ["fill", "on", "hover", "pressed", "tint", "tintHover", "text", "outline"]
    for (const family of ["primary", "destructive", "success", "warning"]) {
      const names = [...tokens.keys()].filter((name) => name.startsWith(`color.${family}.`))
      expect(names).toEqual(roles.map((role) => `color.${family}.${role}`))
    }
  })

  test("the family of a colour follows the accent rule", () => {
    expect(hex("color.primary.on", "light")).toBe("#ffffff")
    expect(hex("color.primary.hover", "light")).toBe("#2e2e2e")
    expect(hex("color.primary.pressed", "light")).toBe("#454545")
    expect(hex("color.primary.hover", "dark")).toBe("#dfdfdf")
    expect(hex("color.destructive.text", "light")).toBe("#c60020")
    expect(hex("color.destructive.outline", "light")).toBe("#ed333b")
    expect(hex("color.success.text", "light")).toBe("#007640")
    expect(hex("color.warning.text", "light")).toBe("#935e00")
    expect(hex("color.warning.text", "dark")).toBe("#f9a300")
  })

  test("tint and tintHover keep their alpha", () => {
    expect(hex("color.destructive.tint", "light")).toBe("#ee343b1a")
    expect(hex("color.destructive.tintHover", "light")).toBe("#ee343b29")
  })

  test("selection is primary.fill at alpha 0.25 and stands outside the families", () => {
    expect(hex("color.selection", "light")).toBe("#17171740")
    expect(hex("color.selection", "dark")).toBe("#f5f5f540")
    expect(token("color.selection").group).toBe("color")
  })

  test("reads a shadow with its parts", () => {
    const shadow = token("shadow.panel").light as ShadowValue
    expect({ ...shadow, color: formatColor(shadow.color) }).toEqual({
      color: "#00000029",
      offsetX: 0,
      offsetY: 8,
      blur: 24,
      spread: -8,
    })
  })

  test("reads durations, curves, springs, weights and opacities", () => {
    expect(token("motion.duration.d160")).toMatchObject({ type: "duration", light: 160 })
    expect(token("motion.curve.out")).toMatchObject({ type: "cubicBezier", light: [0.16, 1, 0.3, 1] })
    expect(token("motion.spring.press.stiffness")).toMatchObject({ type: "number", light: 500 })
    expect(token("motion.spring.unroll.damping")).toMatchObject({ type: "number", light: 46.1 })
    expect(token("text.body.weight")).toMatchObject({ type: "fontWeight", light: 400 })
    expect(token("text.title.tracking")).toMatchObject({ type: "number", light: -0.025 })
    expect(token("opacity.disabled")).toMatchObject({ type: "number", light: 0.5 })
    expect(token("control.touch.lg")).toMatchObject({ type: "dimension", light: 56 })
    expect(token("breakpoint.compact")).toMatchObject({ type: "dimension", light: 640 })
  })

  test("holds every name of the token files and nothing else", () => {
    const groups = [...new Set([...tokens.values()].map((t) => t.group))]
    expect(groups).toEqual([
      "color",
      "space",
      "radius",
      "control",
      "breakpoint",
      "opacity",
      "text",
      "shadow",
      "motion",
    ])
    expect([...tokens.keys()].filter((name) => name.includes("$"))).toEqual([])
    expect(tokens.get("color.primary")).toBeUndefined()
  })

  test("reads the token files of another root", () => {
    const other = readTokens(`${import.meta.dir}/../../docs/specs/2026-12-26-ui-kit-foundation/contracts`)
    expect(formatColor(other.get("color.primary.fill")!.light as ColorValue)).toBe(
      formatColor(parseColor("#171717")),
    )
  })
})
