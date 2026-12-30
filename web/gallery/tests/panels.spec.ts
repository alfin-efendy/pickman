// What an open panel owes to the page around it: which of several is in front, what counts as a press outside, and
// that it hears of all that happens to its trigger. The other tests of a Popover stand in popover.spec.ts.

import type { Page } from "@playwright/test"

import { events, expect, set, settle, test, wait } from "./controls/controls"
import { focusedPart, isThere, key, WINDOW } from "./controls/on-a-popover"
import type { Stage } from "./runner/page"

declare const stage: Stage

/** The panel that lies in front near the lower end of another one, whether it takes a press or not. */
const inFrontAt = (page: Page, part: string) =>
  page.evaluate((part) => {
    for (const layer of document.querySelectorAll<HTMLElement>("[inert]")) layer.inert = false
    const { right, bottom } = stage.partCalled(part)!.getBoundingClientRect()
    const panel = document.elementFromPoint(right - 12, bottom - 12)?.closest("[role=dialog]")
    return panel?.getAttribute("aria-label")
  }, part)

test.describe("the panel that has opened last", () => {
  const WIDE = { width: 900, height: 400 }

  test("is in front, takes Escape and has the focus, also when it turned round on its way out", async ({
    open,
  }) => {
    for (const name of ["one", "two"] as const) {
      const all = { one: true, two: true, three: true }
      await open("three-popovers", { window: WIDE, with: all }, async (page) => {
        expect(await inFrontAt(page, `${name}.panel`)).toBe("three")
        await set(page, { [name]: false })
        await wait(page, 32)
        await set(page, { [name]: true })
        await settle(page)
        expect(await inFrontAt(page, `${name}.panel`)).toBe(name)
        expect(await focusedPart(page)).toBe(`${name}.first`)
        await key(page, "Escape")
        await settle(page)
        expect(await events(page)).toEqual([["onPress", `${name} false`]])
        expect(await isThere(page, "three.panel")).toBe(true)
        await key(page, "Escape")
        expect((await events(page)).slice(1)).toEqual([["onPress", "three false"]])
      })
    }
  })

  test("is in front of one that is on its way out, too", async ({ open }) => {
    await open("three-popovers", { window: WIDE, with: { one: true, two: true } }, async (page) => {
      await set(page, { one: false })
      await wait(page, 16)
      await set(page, { two: false })
      await wait(page, 16)
      await set(page, { one: true })
      expect(await isThere(page, "two.panel")).toBe(true)
      expect(await inFrontAt(page, "one.panel")).toBe("one")
    })
  })

  test("takes along to the front what leaves in it, and comes back without that", async ({ open }) => {
    const given = { one: true, two: true, three: true, isNested: true }
    await open("three-popovers", { window: WIDE, with: given }, async (page) => {
      await set(page, { one: false })
      await wait(page, 32)
      await set(page, { one: true })
      expect(await inFrontAt(page, "inner.panel")).toBe("Inner")
      await settle(page)
      expect(await isThere(page, "inner.panel")).toBe(false)
      expect(await inFrontAt(page, "one.panel")).toBe("one")
      expect(await focusedPart(page)).toBe("one.first")
      await key(page, "Escape")
      expect(await events(page)).toEqual([
        ["onPress", "inner false"],
        ["onPress", "one false"],
      ])
    })
  })

  test("comes to the front without a change of the focus or of what is scrolled in it", async ({ open }) => {
    // A dialog opens below the panel, which is therefore brought to the front again.
    await open("two-panels", { window: WINDOW, with: { first: true, kind: "dialog" } }, async (page) => {
      await page.evaluate(() => {
        const area = document.createElement("div")
        area.id = "area"
        area.style.cssText = "height: 60px; overflow: auto"
        area.innerHTML = '<div style="height: 900px"></div>'
        const wantsFocus = document.createElement("input")
        wantsFocus.autofocus = true
        stage.partCalled("control")!.append(area, wantsFocus)
        area.scrollTop = 200
      })
      await page.locator("[data-part=other]").focus()
      await set(page, { second: true })
      expect(await focusedPart(page)).toBe("other")
      expect(await page.evaluate(() => document.getElementById("area")!.scrollTop)).toBe(200)
    })
  })
})
