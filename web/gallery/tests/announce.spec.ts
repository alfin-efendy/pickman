// `announce` of the folder `shared`, with which Toast tells a text that stands in no region of its own.

import type { Page } from "@playwright/test"

import { expect, middleOf, settle, test, wait } from "./controls/controls"
import { timesHeard } from "./controls/heard"
import type { Stage } from "./runner/page"

declare const stage: Stage

const said = (page: Page) => page.evaluate(() => stage.outcome().said)

const press = async (page: Page, part = "control") => {
  const { x, y } = await middleOf(page, part)
  await page.mouse.click(x, y)
  await settle(page)
}

test("a text is said each time, also the first one and the same one again", async ({ open }) => {
  await open("announces", { with: { texts: [["One"], ["Two"], ["Two"]] } }, async (page) => {
    await press(page)
    expect(await said(page)).toEqual(["One"])
    await press(page)
    await press(page)
    expect(await said(page)).toEqual(["One", "Two", "Two"])
    await press(page, "other")
    expect(await said(page)).toEqual(["One", "Two", "Two", "It failed"])
    // It is heard and not seen, and takes no room on the page.
    const regions = page.locator("[role=status], [role=alert]")
    const boxes = await regions.evaluateAll((all) =>
      all.map((one) => {
        const { width, height } = one.getBoundingClientRect()
        return { width, height, cut: getComputedStyle(one).clipPath }
      }),
    )
    expect(boxes).toEqual(Array(2).fill({ width: 0, height: 0, cut: "inset(50%)" }))
    expect(await timesHeard(page, "Two")).toBeGreaterThan(0)
    expect(await timesHeard(page, "It failed")).toBe(1)
    // What a browser takes for no text at all, no screen reader hears.
    expect(await regions.last().innerText()).toBe("It failed")
    expect(
      await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement
        return scrollWidth <= innerWidth && scrollHeight <= innerHeight
      }),
    ).toBe(true)
  })
})

test("two texts right after each other are both said, in their order", async ({ open }) => {
  await open("announces", { with: { texts: [["One", "Two"], ["Two", "Two"], ["Three"]] } }, async (page) => {
    await press(page)
    expect(await said(page)).toEqual(["One", "Two"])
    await press(page)
    expect(await said(page)).toEqual(["One", "Two", "Two", "Two"])
    // What was said a while ago does not pile up on the page.
    await wait(page, 5000)
    await press(page)
    expect((await said(page)).at(-1)).toBe("Three")
    expect(await page.locator("[role=status]").innerText()).toBe("Three")
  })
})
