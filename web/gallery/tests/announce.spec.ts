// `announce` of the folder `shared`, with which Toast tells a text that stands in no region of its own.

import type { Page } from "@playwright/test"

import { expect, middleOf, settle, test } from "./controls/controls"
import type { Stage } from "./runner/page"

declare const stage: Stage

const said = (page: Page) => page.evaluate(() => stage.outcome().said)

test("a text is said each time, also the first one and the same one again", async ({ open }) => {
  await open("announces", { with: { texts: ["One", "Two", "Two"] } }, async (page) => {
    const press = async (part: string) => {
      const { x, y } = await middleOf(page, part)
      await page.mouse.click(x, y)
      await settle(page)
    }
    await press("control")
    expect(await said(page)).toEqual(["One"])
    await press("control")
    await press("control")
    expect(await said(page)).toEqual(["One", "Two", "Two"])
    await press("other")
    expect(await said(page)).toEqual(["One", "Two", "Two", "It failed"])
    // It is heard and not seen.
    const boxes = await page
      .locator("[role=status], [role=alert]")
      .evaluateAll((all) => all.map((one) => one.getBoundingClientRect().width))
    expect(Math.max(...boxes)).toBeLessThanOrEqual(1)
  })
})
