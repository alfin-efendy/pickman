// A text of one line that ends with an ellipsis where its room is too small.

import type { Page } from "@playwright/test"

import { boxOf, events, expect, set, styleOf, test } from "./controls/controls"

/** Whether the text says that it is cut. */
async function isCut(page: Page) {
  await page.getByRole("button").click()
  return (await events(page)).at(-1)![1]
}

test("knows whether it is cut, also when its text or its room changes", async ({ open }) => {
  await open("cut", {}, async (page) => {
    const { width } = await boxOf(page, "label")
    expect(await isCut(page)).toBe(false)
    // To the px in which it stands, and one less.
    await set(page, { width: Math.ceil(width) })
    expect(await isCut(page)).toBe(false)
    await set(page, { width: Math.floor(width) - 1 })
    expect(await isCut(page)).toBe(true)
    await set(page, { text: "Black" })
    expect(await isCut(page)).toBe(false)
    await set(page, { text: "Black and white and every colour between them", width: 200 })
    expect(await isCut(page)).toBe(true)
  })
})

test("stays in one line, and ends with an ellipsis", async ({ open }) => {
  await open("cut", {}, async (page) => {
    const whole = await boxOf(page, "label")
    await set(page, { width: 60 })
    const cut = await boxOf(page, "label")
    expect([cut.width, cut.height]).toEqual([60, whole.height])
    expect(await styleOf(page, "label", "text-overflow", "overflow-x")).toEqual(["ellipsis", "hidden"])
    await expect(page.getByRole("button", { name: "Black and white" })).toHaveCount(1)
  })
})
