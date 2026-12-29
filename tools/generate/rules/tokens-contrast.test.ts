import { describe, expect, test } from "bun:test"

import { parseColor } from "../../../web/svelte/src/behavior/accent"
import { readTokens } from "../tokens"
import { refuse } from "./tokens-contrast"

type Mode = "light" | "dark"

/** What the rule says once some colours of one mode have another value. */
function refusals(mode: Mode, colors: Record<string, string>) {
  const tokens = readTokens()
  for (const [name, color] of Object.entries(colors))
    tokens.set(name, { ...tokens.get(name)!, [mode]: parseColor(color) })
  return refuse({ root: "", tokens })
}

const reasons = (mode: Mode, colors: Record<string, string>) =>
  refusals(mode, colors).map((refusal) => refusal.reason)

// One colour lowered for each row of the table under Constraints in the spec. The contrasts were
// worked out beside the code, with the formula of WCAG 2.2.
const ROWS: [Mode, string, string, string, string, string][] = [
  ["dark", "color.foreground", "#505050", "color.background #151515", "2.264", "4.5"],
  ["light", "color.mutedForeground", "#9a9a9a", "color.background #fcfcfc", "2.742", "4.5"],
  ["light", "color.primary.on", "#606060", "color.primary.fill #171717", "2.850", "4.5"],
  ["light", "color.success.text", "#a0a0a0", "color.card #f5f5f5", "2.398", "4.5"],
  ["dark", "color.outline", "#404040", "color.card #1c1c1c", "1.643", "3"],
  ["light", "color.ring", "#bdbdbd", "color.background #fcfcfc", "1.831", "3"],
  ["light", "color.warning.outline", "#bdbdbd", "color.background #fcfcfc", "1.831", "3"],
]

describe("the rule for the contrast of colours", () => {
  test("today's values pass", () => {
    expect(refuse({ root: "", tokens: readTokens() })).toEqual([])
  })

  for (const [mode, name, color, surface, contrast, minimum] of ROWS) {
    test(`${name} lowered in ${mode} is refused, with both colours, the contrast and the minimum`, () => {
      const found = refusals(mode, { [name]: color })
      expect(found).toContainEqual({
        place: `design/tokens/${mode}.tokens.json`,
        reason: `${name} ${color} on ${surface}: the contrast is ${contrast}:1 and the minimum is ${minimum}:1`,
      })
      // Only this colour changed, and only in this mode, so nothing else is refused.
      expect(found.filter((one) => !one.reason.startsWith(`${name} `))).toEqual([])
      expect(found.filter((one) => one.place !== `design/tokens/${mode}.tokens.json`)).toEqual([])
    })
  }

  test("measures every pair of the table, 61 in light and 61 in dark, and no other", () => {
    // One grey for every colour: each pair that is measured has a contrast of 1 and is refused.
    const tokens = readTokens()
    const gray = parseColor("#777777")
    for (const [name, token] of tokens)
      if (token.group === "color") tokens.set(name, { ...token, light: gray, dark: gray })
    const found = refuse({ root: "", tokens })
    const pairsIn = (mode: Mode) =>
      found
        .filter((one) => one.place === `design/tokens/${mode}.tokens.json`)
        .map((one) => one.reason.replace(/ #[0-9a-f]+/g, "").replace(/(, which makes)?: the contrast.*/, ""))
        .sort()

    const expected = [
      "color.foreground on color.background",
      "color.foreground on color.background under color.hover",
      "color.foreground on color.background under color.pressed",
      "color.foreground on color.background under color.selection",
      "color.foreground on color.card",
      "color.foreground on color.card under color.hover",
      "color.foreground on color.card under color.pressed",
      "color.foreground on color.card under color.selection",
      "color.mutedForeground on color.background",
      "color.mutedForeground on color.background under color.hover",
      "color.mutedForeground on color.background under color.pressed",
      "color.mutedForeground on color.card",
      "color.mutedForeground on color.card under color.hover",
      "color.outline on color.background",
      "color.outline on color.card",
      "color.ring on color.background",
      "color.ring on color.card",
      ...["primary", "destructive", "success", "warning"].flatMap((family) => [
        `color.${family}.on on color.${family}.fill`,
        `color.${family}.on on color.${family}.hover`,
        `color.${family}.on on color.${family}.pressed`,
        `color.${family}.text on color.background`,
        `color.${family}.text on color.background under color.${family}.tint`,
        `color.${family}.text on color.background under color.${family}.tintHover`,
        `color.${family}.text on color.card`,
        `color.${family}.text on color.card under color.${family}.tint`,
        `color.${family}.text on color.card under color.${family}.tintHover`,
        `color.${family}.outline on color.background`,
        `color.${family}.outline on color.card`,
      ]),
    ].sort()
    expect(expected).toHaveLength(61)
    expect(pairsIn("light")).toEqual(expected)
    expect(pairsIn("dark")).toEqual(expected)
    expect(found).toHaveLength(122)
  })

  test("a contrast just below 4.5 is refused and is not shown as 4.5", () => {
    // On #fcfcfc, #5e7795 has 4.49999 and #677784 has 4.50001.
    const plain = (color: string) =>
      reasons("light", { "color.foreground": color }).filter((one) =>
        one.includes("on color.background #fcfcfc:"),
      )
    expect(plain("#5e7795")).toEqual([
      "color.foreground #5e7795 on color.background #fcfcfc: the contrast is 4.499:1 and the minimum is 4.5:1",
    ])
    expect(plain("#677784")).toEqual([])
  })

  test("a veil is laid over the surface and rounded to 8 bits before the measuring", () => {
    // hover over card is 228.48, so 228 or #e4. There this colour has 4.496; on 228.48 it would pass.
    expect(reasons("light", { "color.mutedForeground": "#606867" })).toContain(
      "color.mutedForeground #606867 on color.card #f5f5f5 under color.hover #0b0b0b12, which makes #e4e4e4: the contrast is 4.496:1 and the minimum is 4.5:1",
    )
  })

  test("a colour with alpha is laid over its surface too", () => {
    // #7e7e7e at alpha 128 over #fcfcfc is 188.75, so #bdbdbd, which has 1.831 there. Opaque it passes.
    expect(reasons("light", { "color.outline": "#7e7e7e80" })).toContain(
      "color.outline #7e7e7e80 on color.background #fcfcfc: the contrast is 1.831:1 and the minimum is 3:1",
    )
  })

  test("mutedForeground on card under pressed is not measured", () => {
    // Nearly the colour of the page: every other surface refuses it.
    const found = reasons("light", { "color.mutedForeground": "#f0f0f0" })
    expect(found).toHaveLength(5)
    expect(found.filter((one) => one.includes("color.card") && one.includes("color.pressed"))).toEqual([])
  })

  test("a colour of the table that no file holds is refused by its name, once in each mode", () => {
    const tokens = readTokens()
    tokens.delete("color.ring")
    expect(refuse({ root: "", tokens })).toEqual(
      ["light", "dark"].map((mode) => ({
        place: `design/tokens/${mode}.tokens.json`,
        reason: "color.ring is missing, so its contrast cannot be measured",
      })),
    )
  })
})
