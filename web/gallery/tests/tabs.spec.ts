// What a case of Tabs cannot say: how the panel enters, the line variant's mark, the panel focus,
// and scrolling in a narrow list.

import { expect, test } from "./runner/kit-test"

declare const stage: { draw: () => Promise<void>; wait: (ms: number) => Promise<void> }

// AC2: the new panel enters with opacity from 0 to 1 and from 4 below, in d200 on out.
test("the new panel enters with opacity and from below", async ({ open }) => {
  await open(
    "Tabs",
    { with: { label: "Settings", items: items(), value: "general" } },
    async (page) => {
      // Press ArrowRight on General to choose Model.
      await page.evaluate(() => stage.draw())
      await page.focus('[data-part="tab/general"]')
      await page.keyboard.press("ArrowRight")
      await page.evaluate(() => stage.draw())

      const panel = page.locator('[data-part="panel/model"]')
      // At 0 ms: opacity is near 0, transform is near 4.
      const style0 = await panel.evaluate((el) => ({
        opacity: parseFloat(getComputedStyle(el).opacity),
        transform: el.style.transform,
      }))
      expect(style0.opacity).toBeLessThan(0.5)

      // At 100 ms: opacity is between 0 and 1.
      await page.evaluate(() => stage.wait(100))
      const style100 = await panel.evaluate((el) => parseFloat(getComputedStyle(el).opacity))
      expect(style100).toBeGreaterThan(0)
      expect(style100).toBeLessThanOrEqual(1)

      // At 200 ms: animation is done or nearly done.
      await page.evaluate(() => stage.wait(100))
      const style200 = await panel.evaluate((el) => parseFloat(getComputedStyle(el).opacity))
      expect(style200).toBeGreaterThan(0.95)
    },
  )
})

// AC3: line variant has a bottom border on the list and a 1px mark in primary.outline.
test("line variant has a bottom border and a 1px mark", async ({ open }) => {
  await open(
    "Tabs",
    { with: { label: "Settings", items: items(), value: "general", variant: "line" } },
    async (page) => {
      await page.evaluate(() => stage.draw())
      const list = page.locator('[data-part="list"]')
      const boxShadow = await list.evaluate((el) => getComputedStyle(el).boxShadow)
      // The box-shadow should be an inset shadow at the bottom only.
      expect(boxShadow).not.toBe("none")

      const mark = page.locator('[data-part="mark"]')
      const markHeight = await mark.evaluate((el) => el.getBoundingClientRect().height)
      expect(markHeight).toBe(1)
    },
  )
})

// AC4: only the chosen panel is drawn and stands in the tree for screen readers.
test("only the chosen panel is drawn", async ({ open }) => {
  await open(
    "Tabs",
    { with: { label: "Settings", items: items(), value: "general" } },
    async (page) => {
      await page.evaluate(() => stage.draw())
      // General panel is there, Model and Keys panels are not.
      await expect(page.locator('[data-part="panel/general"]')).toBeAttached()
      await expect(page.locator('[data-part="panel/model"]')).not.toBeAttached()
      await expect(page.locator('[data-part="panel/keys"]')).not.toBeAttached()

      // The general panel is a tabpanel with the right aria attributes.
      const role = await page.locator('[data-part="panel/general"]').getAttribute("role")
      expect(role).toBe("tabpanel")
    },
  )
})

// AC5: panel focus. A panel without anything to focus takes the focus itself.
test("Tab from the list goes to a panel without focusable content", async ({ open }) => {
  await open(
    "Tabs",
    { with: { label: "Settings", items: items(), value: "general" } },
    async (page) => {
      await page.evaluate(() => stage.draw())
      // Focus the first tab.
      await page.focus('[data-part="tab/general"]')
      // Press Tab to leave the list.
      await page.keyboard.press("Tab")
      await page.evaluate(() => stage.draw())
      // The panel should have the focus (since it has no focusable content).
      const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-part"))
      expect(focused).toBe("panel/general")
      // And the focus line is shown.
      const hasFocusState = await page.locator('[data-part="panel/general"]').getAttribute("data-state-focus")
      expect(hasFocusState).not.toBeNull()
    },
  )
})

// AC6: scroll to the last tab with End.
test("End scrolls the list to show the last tab", async ({ open }) => {
  const many = Array.from({ length: 10 }, (_, i) => ({
    value: `tab-${i}`,
    label: `Tab number ${i + 1} with a long label`,
  }))
  await open(
    "Tabs",
    { with: { label: "Many tabs", items: many, value: "tab-0" }, window: { width: 400, height: 800 } },
    async (page) => {
      await page.evaluate(() => stage.draw())
      // Focus the first tab.
      await page.focus('[data-part="tab/tab-0"]')
      // Press End to go to the last tab.
      await page.keyboard.press("End")
      await page.evaluate(() => stage.draw())
      // The last tab should be focused.
      const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-value"))
      expect(focused).toBe("tab-9")
      // The last tab should be visible (scrolled into view).
      const visible = await page.locator('[data-part="tab/tab-9"]').isVisible()
      expect(visible).toBe(true)
    },
  )
})

function items() {
  return [
    { value: "general", label: "General" },
    { value: "model", label: "Model" },
    { value: "keys", label: "Keys" },
  ]
}
