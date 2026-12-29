import { describe, expect, test } from "bun:test"

import accentVectors from "../../../../design/vectors/accent.json"
import darkTokens from "../../../../design/tokens/dark.tokens.json"
import lightTokens from "../../../../design/tokens/light.tokens.json"
import { accentFamily, contrast, formatColor, over, parseColor, type Mode, type Rgb } from "./accent"

const surfacesOf = (mode: Mode): { page: Rgb; card: Rgb } => {
  const file = mode === "light" ? lightTokens : darkTokens
  return {
    page: parseColor(file.color.background.$value.hex),
    card: parseColor(file.color.card.$value.hex),
  }
}

const channelsApart = (a: string, b: string) => {
  const x = parseColor(a)
  const y = parseColor(b)
  return Math.max(Math.abs(x.r - y.r), Math.abs(x.g - y.g), Math.abs(x.b - y.b), Math.abs(x.a - y.a))
}

describe("contrast", () => {
  test("black against white is 21", () => {
    expect(contrast(parseColor("#000000"), parseColor("#ffffff"))).toBeCloseTo(21, 6)
  })

  test("a colour against itself is 1", () => {
    expect(contrast(parseColor("#0285f7"), parseColor("#0285f7"))).toBeCloseTo(1, 6)
  })

  test("the order of the two colours does not matter", () => {
    const a = parseColor("#171717")
    const b = parseColor("#fcfcfc")
    expect(contrast(a, b)).toBeCloseTo(contrast(b, a), 12)
  })
})

describe("over", () => {
  test("black at alpha 0x80 over white leaves 255 - 128 in every channel", () => {
    expect(formatColor(over(parseColor("#00000080"), parseColor("#ffffff")))).toBe("#7f7f7f")
  })

  test("an opaque colour hides the surface", () => {
    expect(formatColor(over(parseColor("#ee343b"), parseColor("#151515")))).toBe("#ee343b")
  })

  test("a fully transparent colour leaves the surface", () => {
    expect(formatColor(over(parseColor("#ee343b00"), parseColor("#151515")))).toBe("#151515")
  })
})

describe("accentFamily against design/vectors/accent.json", () => {
  const tolerance = accentVectors.tolerance

  for (const kase of accentVectors.cases) {
    test(`${kase.fill} in ${kase.mode}`, () => {
      const family = accentFamily(parseColor(kase.fill), surfacesOf(kase.mode as Mode), kase.mode as Mode)
      const got = {
        fill: formatColor(family.fill),
        on: formatColor(family.on),
        hover: formatColor(family.hover),
        pressed: formatColor(family.pressed),
        text: formatColor(family.text),
        outline: formatColor(family.outline),
      }
      const roles = ["fill", "on", "hover", "pressed", "text", "outline"] as const
      const report = roles.map(
        (role) =>
          `${role}: ${got[role]} against ${kase[role]}, ${channelsApart(got[role], kase[role])} apart`,
      )
      const tooFarApart = roles.filter((role) => channelsApart(got[role], kase[role]) > tolerance)
      expect({ tooFarApart, report }).toEqual({ tooFarApart: [], report })
    })
  }

  test("tint and tintHover keep their alpha and are not mixed with a surface", () => {
    const family = accentFamily(parseColor("#ee343b"), surfacesOf("light"), "light")
    expect(formatColor(family.tint)).toBe("#ee343b1a")
    expect(formatColor(family.tintHover)).toBe("#ee343b29")
  })

  test("every case of the file is covered", () => {
    expect(accentVectors.cases.length).toBe(34)
  })
})
