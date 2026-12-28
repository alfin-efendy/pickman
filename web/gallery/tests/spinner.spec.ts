// What a case of Spinner cannot say: how it moves, and what is announced under other words.

import type { Page } from "@playwright/test"

import { defaultWords } from "../../svelte/src/behavior/words"
import { expect, test } from "./runner/kit-test"
import type { Stage } from "./runner/page"

declare const stage: Stage

/** How far it has turned, in degrees, and its opacity. */
const look = (page: Page) =>
  page.evaluate(() => {
    const { transform, opacity } = getComputedStyle(stage.partCalled("spinner")!)
    const { a, b } = new DOMMatrix(transform)
    return { turn: (Math.atan2(b, a) * 180) / Math.PI, opacity: Number(opacity) }
  })

/** The look at the start and after each of these times. */
async function looks(page: Page, after: number[]) {
  const seen = [await look(page)]
  let now = 0
  for (const at of after) {
    await page.evaluate((ms) => stage.wait(ms), at - now)
    seen.push(await look(page))
    now = at
  }
  return seen
}

test("a Spinner turns once in a second, evenly", async ({ open }) => {
  const seen = await open("Spinner", {}, (page) => looks(page, [350, 700, 1000]))
  // 252 degrees are 108 the other way round.
  for (const [index, turn] of [0, 126, -108, 0].entries()) expect(seen[index]!.turn).toBeCloseTo(turn, 1)
  expect(seen.map(({ opacity }) => opacity)).toEqual([1, 1, 1, 1])
})

test("under reduced motion a Spinner stands still, and its opacity goes to 0.4 and back", async ({
  open,
}) => {
  const seen = await open("Spinner", { motion: "reduced" }, (page) => looks(page, [350, 700, 1050, 1400]))
  for (const { turn } of seen) expect(turn).toBeCloseTo(0, 6)
  // Halfway through its time, `inOut` has covered 0.595971 of its way: design/vectors/curves.json.
  const down = 1 - 0.6 * 0.595971
  const up = 0.4 + 0.6 * 0.595971
  for (const [index, opacity] of [1, down, 0.4, up, 1].entries())
    expect(seen[index]!.opacity).toBeCloseTo(opacity, 4)
})

test("a Spinner without a label is announced with the word of the theme", async ({ run }) => {
  const theme = { words: { ...defaultWords, loading: "Wird geladen" } }
  const access = (name: string) => ({ access: { role: "status", name } })
  expect(await run("Spinner", { expect: access("Wird geladen") }, theme)).toEqual([])
  const own = { with: { label: "Loading models" }, expect: access("Loading models") }
  expect(await run("Spinner", own, theme)).toEqual([])
})

test("a Spinner has three sizes, and with aria-hidden it is drawn and not announced", async ({ run }) => {
  for (const [size, width] of [
    [undefined, 16],
    ["sm", 14],
    ["md", 16],
    ["lg", 24],
  ] as const) {
    const one = { with: { ...(size && { size }) }, expect: { size: { spinner: { width, height: width } } } }
    expect(await run("Spinner", one)).toEqual([])
  }
  const hidden = {
    with: { "aria-hidden": "true" },
    expect: { visible: { spinner: true, track: true, arc: true }, access: { role: "none" } },
  }
  expect(await run("Spinner", hidden)).toEqual([])
})

test("the ring of a Spinner fills its place and stays inside it, whatever its size", async ({ open }) => {
  for (const [size, width] of [
    ["sm", 14],
    ["md", 16],
    ["lg", 24],
  ] as const) {
    const lines = await open("Spinner", { with: { size } }, (page) =>
      page.evaluate(() =>
        ["track", "arc"].map((part) => {
          const circle = stage.partCalled(part) as SVGCircleElement
          // The box of a circle leaves out its line, which stands half outside.
          return circle.getBBox().width + parseFloat(getComputedStyle(circle).strokeWidth)
        }),
      ),
    )
    expect(lines).toEqual([width, width])
  }
})

test("a Spinner and its ring are twice as large at a text size of 200%", async ({ open }) => {
  const drawn = await open("Spinner", { textScale: 2 }, (page) =>
    page.evaluate(() => {
      const circle = stage.partCalled("arc") as SVGCircleElement
      const { width, height } = stage.partCalled("spinner")!.getBoundingClientRect()
      const line = parseFloat(getComputedStyle(circle).strokeWidth)
      return { width, height, line, ring: circle.getBBox().width + line }
    }),
  )
  expect(drawn).toEqual({ width: 32, height: 32, line: 4, ring: 32 })
})

test("a Spinner hands on the attributes that it does not know, and keeps its own look", async ({ open }) => {
  const given = { class: "mine", style: "margin-top: 3px", id: "wait", "data-part": "busy" }
  const seen = await open("Spinner", { with: given }, (page) =>
    page.evaluate(() => {
      const element = document.getElementById("wait")!
      const { width, marginTop } = getComputedStyle(element)
      return { width, marginTop, class: element.className, part: element.dataset["part"] }
    }),
  )
  expect(seen).toMatchObject({ width: "16px", marginTop: "3px", part: "busy" })
  expect(seen.class.split(" ")).toContain("mine")
})
