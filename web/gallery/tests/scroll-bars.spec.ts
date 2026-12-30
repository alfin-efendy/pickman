// Panels where a scroll bar takes room of the window, as on Windows. Playwright hides the bars of Chromium, so this
// file starts it without that. WebKit shows one as soon as a page draws it itself, and Firefox shows none in a test.

import type { Page } from "@playwright/test"

import { draw, events, expect, settle, test } from "./controls/controls"
import { APART, focusedPart, isThere, near, placeOf, press } from "./controls/on-a-popover"

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } })
test.skip(({ browserName }) => browserName === "firefox", "Firefox shows no scroll bar in a test")

const BAR = 15

async function showBars(page: Page) {
  await page.addStyleTag({
    content: `::-webkit-scrollbar { width: ${BAR}px; height: ${BAR}px; background: #eee }
      ::-webkit-scrollbar-thumb { background: #888 }`,
  })
  // WebKit gives the page its new bars only when it gets some.
  for (const overflow of ["hidden", ""]) {
    await page.evaluate((overflow) => (document.documentElement.style.overflow = overflow), overflow)
    await draw(page)
  }
}

/** Drags the mouse. The browser scrolls in its own time. */
async function drag(page: Page, from: readonly [number, number], to: readonly [number, number]) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await draw(page)
  await page.mouse.move(...to)
  await page.mouse.up()
  await settle(page)
}

test("a press on the scroll bar of the page closes nothing, and the panel follows", async ({ open }) => {
  for (const dir of ["ltr", "rtl"] as const) {
    const given = { left: 200, top: 100, page: 2500 }
    await open("a-popover", { window: { width: 600, height: 400 }, with: given }, async (page) => {
      await showBars(page)
      await page.evaluate((dir) => (document.documentElement.dir = dir), dir)
      await draw(page)
      await press(page, "control")
      await settle(page)
      expect(await focusedPart(page)).toBe("first")
      const pressedAt = page.evaluate(
        () =>
          new Promise<number>((next) =>
            window.addEventListener("pointerdown", ({ clientX }) => next(clientX), { once: true }),
          ),
      )
      // WebKit has it at the left there, and counts from its other side.
      const isAtLeft = dir === "rtl" && test.info().project.name === "webkit"
      const x = isAtLeft ? 6 : 594
      // Below the piece that one drags, where the page goes on by a window.
      await page.mouse.click(x, 300)
      expect(await pressedAt).toBe(isAtLeft ? 6 - BAR : x)
      await expect.poll(() => page.evaluate(() => scrollY), { message: dir }).toBeGreaterThan(20)
      await settle(page)
      expect(await events(page), dir).toEqual([["onPress", true]])
      expect(await isThere(page)).toBe(true)
      expect(near((await placeOf(page)).distance, APART)).toBe(true)
      expect(await focusedPart(page)).toBe("first")
      // Beside the bar it is the page.
      await page.mouse.click(isAtLeft ? 40 : 575, 390)
      await settle(page)
      expect((await events(page)).slice(1), dir).toEqual([["onPress", false]])
    })
  }
})

test("nor does one on the scroll bar of an area of the page, on whichever side it stands", async ({
  open,
}) => {
  for (const dir of ["ltr", "rtl"] as const)
    for (const scale of [1, 1.5])
      await open("a-popover", { window: { width: 900, height: 500 }, with: { left: 400 } }, async (page) => {
        await showBars(page)
        await page.evaluate(
          ([dir, scale]) => {
            const area = document.createElement("div")
            area.id = "area"
            area.dir = dir
            area.style.cssText = `position: fixed; left: 20px; top: 240px; width: 100px; height: 100px; padding: 20px;
              overflow: scroll; border: 4px solid; transform: scale(${scale}); transform-origin: 0 0`
            area.innerHTML = '<div style="height: 900px; width: 60px"></div>'
            document.body.append(area)
          },
          [dir, scale] as const,
        )
        await press(page, "control")
        await settle(page)
        const at = (x: number, y: number) => [20 + x * scale, 240 + y * scale] as const
        // 148 in all, with a line of 4 on each side and the bar beside it.
        const bar = dir === "ltr" ? 148 - 4 - 8 : 4 + 8
        await drag(page, at(bar, 8), at(bar, 40))
        // The other bar, and the line around it all.
        await page.mouse.click(...at(70, 148 - 4 - 8))
        await settle(page)
        expect(await events(page), `${dir} ${scale}`).toEqual([["onPress", true]])
        expect(await page.evaluate(() => document.getElementById("area")!.scrollTop)).toBeGreaterThan(0)
        // Its padding on the other side is no bar.
        await page.mouse.click(...at(dir === "ltr" ? 4 + 8 : 148 - 4 - 8, 60))
        await settle(page)
        expect((await events(page)).slice(1), `${dir} ${scale}`).toEqual([["onPress", false]])
      })
})
