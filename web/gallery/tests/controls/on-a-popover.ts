// What the tests of a Popover ask of a page: where the panel stands, how it is drawn, and who has the focus.

import type { Page } from "@playwright/test"

import type { Stage } from "../runner/page"
import { boxOf, draw, expect, middleOf } from "./controls"

declare const stage: Stage

export const SIDES = ["top", "right", "bottom", "left"] as const
export type Side = (typeof SIDES)[number]

/** The contract: 8 to the trigger and to every edge of the window. */
export const APART = 8
export const WINDOW = { width: 600, height: 400 }

export const focusedPart = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement
    const use = element?.closest("[data-use]")?.getAttribute("data-use")
    return [use, element?.getAttribute("data-part") ?? element?.tagName].filter(Boolean).join(".")
  })

export const isThere = (page: Page, part = "panel") =>
  page.evaluate((part) => stage.partCalled(part) !== undefined, part)

/** The panel as it is drawn now: its opacity, its scale, its way, and the point that it grows from. */
export const drawnNow = (page: Page) =>
  page.evaluate(() => {
    const panel = stage.partCalled("panel")!
    const { opacity, scale, translate, transformOrigin } = getComputedStyle(panel)
    const [x = 0, y = 0] = translate === "none" ? [] : translate.split(" ").map(parseFloat)
    const { offsetWidth, offsetHeight } = panel as HTMLElement
    const [left, top] = transformOrigin.split(" ").map(parseFloat) as [number, number]
    return {
      opacity: Number(opacity),
      scale: scale === "none" ? 1 : Number(scale),
      x,
      y,
      origin: [Math.round((left / offsetWidth) * 2) / 2, Math.round((top / offsetHeight) * 2) / 2],
    }
  })

export async function press(page: Page, part: string) {
  const { x, y } = await middleOf(page, part)
  await page.mouse.click(x, y)
  await draw(page)
}

export async function key(page: Page, name: string) {
  await page.keyboard.press(name)
  await draw(page)
}

/** The distance between the trigger and the panel, along the side on which it stands. */
export async function placeOf(page: Page) {
  const [trigger, panel] = [await boxOf(page, "control"), await boxOf(page, "panel")]
  const apart: Record<Side, number> = {
    top: trigger.top - panel.bottom,
    right: panel.left - trigger.right,
    bottom: panel.top - trigger.bottom,
    left: trigger.left - panel.right,
  }
  const [side, distance] = Object.entries(apart).sort(([, one], [, other]) => other - one)[0]!
  return { side, distance, trigger, panel }
}

export const near = (value: number, to: number) => Math.abs(value - to) <= 0.6

/** Whether the panel keeps its distance to the trigger and to every edge of the window. */
export async function expectInPlace(page: Page, side: Side) {
  const { side: found, distance, panel, trigger } = await placeOf(page)
  expect(found).toBe(side)
  expect(near(distance, APART), `${distance} to the trigger`).toBe(true)
  const { clientWidth, clientHeight } = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    clientHeight: innerHeight,
  }))
  const edges = [panel.left, panel.top, clientWidth - panel.right, clientHeight - panel.bottom]
  for (const edge of edges) expect(edge, `the edges ${edges.join(", ")}`).toBeGreaterThanOrEqual(APART - 0.6)
  return { panel, trigger }
}
