// How wide a panel is, and what stands in it: a text field and a Field take all the room that the panel allows, and
// everything else as much as it needs. Flutter and egui do so too, with the same numbers in tests of their own. It runs
// in three browsers.

import type { Page } from "@playwright/test"

import { boxOf, draw, expect, set, settle, test } from "./controls/controls"
import { FIELDS } from "./controls/what-fills-a-panel"

const HERE = "fields-in-a-popover"
/** The contract: at most 320, with a padding of 16 at both sides. */
const [PANEL, INSIDE] = [320, 288]
const WIDE = { width: 1200, height: 800 }
const PHONE = { width: 320, height: 568 }

const width = async (page: Page, part: string) => Math.round((await boxOf(page, part)).width)
const widths = async (page: Page) => [await width(page, "it"), await width(page, "panel")]
/** By how much what stands in the panel is wider than that. */
const tooWide = (page: Page) =>
  page.evaluate(() =>
    Math.max(...[...document.querySelectorAll(".pm-panel")].map((one) => one.scrollWidth - one.clientWidth)),
  )
const at = (what: string, given: Record<string, unknown> = {}, window = WIDE) => ({
  window,
  with: { what, ...given },
})

for (const what of FIELDS)
  test.describe(`${what} in a panel`, () => {
    test("is as wide as that allows, at every text size", async ({ open }) => {
      for (const [window, expected] of [
        [WIDE, [INSIDE, PANEL]],
        // 8 stay free at each side of the window.
        [PHONE, [272, 304]],
      ] as const)
        await open(HERE, at(what, {}, window), async (page) => {
          expect(await widths(page)).toEqual(expected)
          await page.evaluate(() => void (document.documentElement.style.fontSize = "200%"))
          await settle(page)
          expect(await widths(page), "at 200%").toEqual(expected)
          expect(await tooWide(page)).toBe(0)
        })
    })

    test("is so in a browser without field-sizing", async ({ open }) => {
      await open(HERE, at(what), async (page) => {
        await page.addStyleTag({ content: "input, textarea { field-sizing: fixed !important }" })
        for (let time = 0; time < 2; time++) await draw(page)
        expect(await widths(page)).toEqual([INSIDE, PANEL])
      })
    })

    test("is so on each side of the trigger, and in a panel in a panel", async ({ open }) => {
      for (const side of ["top", "right", "bottom", "left"])
        for (const align of ["start", "center", "end"])
          await open(HERE, at(what, { side, align }), async (page) =>
            expect(await widths(page), `${side}, ${align}`).toEqual([INSIDE, PANEL]),
          )
      await open(HERE, at(what, { how: "in a panel in a panel" }), async (page) => {
        const panels = await page
          .locator(".pm-panel")
          .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().width)))
        // The outer one holds only a Button.
        expect(panels[0]).toBeLessThan(200)
        expect(panels[1]).toBe(PANEL)
        expect(await width(page, "it")).toBe(INSIDE)
      })
    })

    test("gets less where the window has less beside the trigger", async ({ open }) => {
      for (const side of ["right", "left"])
        await open(HERE, at(what, { side }, { width: 600, height: 600 }), async (page) => {
          const [it, panel] = await widths(page)
          expect(panel).toBeLessThan(PANEL)
          expect(panel).toBeGreaterThan(200)
          expect(it).toBe(panel! - 32)
          expect(await tooWide(page)).toBe(0)
        })
    })

    test("keeps the width that an application gives it", async ({ open }) => {
      await open(HERE, at(what, { width: "120px" }), async (page) =>
        expect(await widths(page)).toEqual([120, 152]),
      )
      await open(HERE, at(what, { width: "50%" }), async (page) =>
        expect(await widths(page)).toEqual([INSIDE / 2, PANEL]),
      )
    })

    test("shares the room with what stands beside it", async ({ open }) => {
      for (const how of ["in a row", "in a row of boxes"])
        for (const [window, half] of [
          [WIDE, 140],
          [PHONE, 132],
        ] as const)
          await open(HERE, at(what, { how }, window), async (page) => {
            expect([await width(page, "it"), await width(page, "other")], how).toEqual([half, half])
            expect(await tooWide(page), how).toBe(0)
          })
      for (const [window, rest] of [
        [WIDE, INSIDE - 28],
        [PHONE, 272 - 28],
      ] as const)
        await open(HERE, at(what, { how: "beside an icon" }, window), async (page) => {
          expect(await width(page, "it")).toBe(rest)
          expect(await tooWide(page)).toBe(0)
        })
    })

    test("is as high as on the page", async ({ open }) => {
      const height = async (page: Page) => (await boxOf(page, "it")).height
      const inside = await open(HERE, at(what), height)
      expect(await open(HERE, at(what, { how: "on the page" }), height)).toBe(inside)
    })
  })

test("the texts of a Field do not change the width of its panel", async ({ open }) => {
  const texts = [
    "No.",
    "Text on it turns black or white by itself.",
    "All of it is said once more here. ".repeat(4),
  ]
  for (const what of FIELDS.filter((what) => what.startsWith("Field")))
    await open(HERE, at(what), async (page) => {
      for (const description of texts)
        for (const error of [undefined, ...texts]) {
          await set(page, { description, error })
          await settle(page)
          expect(await widths(page), `${what}: ${description} ${error}`).toEqual([INSIDE, PANEL])
        }
    })
})

test("a panel without any of them is as wide as its content", async ({ open }) => {
  await open(HERE, at("plain"), async (page) => expect(await widths(page)).toEqual([100, 132]))
  await open(HERE, at("Button"), async (page) => {
    const [button, panel] = await widths(page)
    expect(panel! - button!).toBe(32)
  })
})

test("outside of a panel a text field without a limit stays 208 wide", async ({ open }) => {
  for (const what of FIELDS.slice(0, 5))
    await open(HERE, at(what, { how: "on the page" }), async (page) =>
      expect(await width(page, "it"), what).toBe(208),
    )
})

for (const javaScriptEnabled of [false, true])
  test(`a page from a server has the same widths ${javaScriptEnabled ? "with its scripts" : "without scripts"}`, async ({
    fromServer,
  }) => {
    const { page, wake } = await fromServer("fields", { javaScriptEnabled })
    if (javaScriptEnabled) await wake()
    for (const what of FIELDS) {
      const found = []
      for (const one of ['[data-part="it"]', ".pm-panel"])
        found.push(
          Math.round((await page.locator(`[data-what="${what}"] ${one}`).first().boundingBox())!.width),
        )
      expect(found, what).toEqual([INSIDE, PANEL])
    }
  })
