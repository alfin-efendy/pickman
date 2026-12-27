// The picture of one example of the gallery: the example alone in its window, after its steps.

import type { Browser, Page } from "@playwright/test"

import { StepFault } from "../runner/steps"
import { breaksIn, openAlone, takeSteps, type Exhibit } from "./alone"

export type Mode = "light" | "dark"

/**
 * Puts what the stylesheet or an SVG moves for ever back to its start. Playwright pictures a loop of the
 * stylesheet as if there were none, so its first values become those of the element itself.
 */
const rewind = (page: Page) =>
  page.evaluate(() => {
    const loops = document
      .getAnimations()
      .filter(({ effect }) => !Number.isFinite(effect?.getComputedTiming().endTime))
    for (const loop of loops) loop.currentTime = 0
    // A `::before` has no style that could take them, and is pictured as if it had no loop.
    for (const loop of loops) if (!(loop.effect as KeyframeEffect).pseudoElement) loop.commitStyles()
    for (const drawing of document.querySelectorAll("svg")) {
      drawing.pauseAnimations()
      drawing.setCurrentTime(0)
    }
  })

/** What the window leaves out of the page, below it or at its side. */
const leftOutIn = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement
    const [wider, higher] = [scrollWidth - clientWidth, scrollHeight - clientHeight]
    return [
      ...(higher > 0 ? [`it is ${higher} px higher than its window`] : []),
      ...(wider > 0 ? [`it is ${wider} px wider than its window`] : []),
    ]
  })

/** What of an example its picture would not show, because its window is too small. */
export const leftOutOf = (browser: Browser, exhibit: Exhibit): Promise<string[]> =>
  openAlone(browser, exhibit, {}, async (page) => {
    await takeSteps(exhibit, page)
    return await leftOutIn(page)
  })

/** The picture as a PNG, with `scale` pixels to one px of the page. */
export async function pictureOf(
  browser: Browser,
  exhibit: Exhibit,
  { mode, scale = 1 }: { mode: Mode; scale?: number },
): Promise<Uint8Array> {
  const user = { colorScheme: mode, deviceScaleFactor: scale }
  return await openAlone(browser, exhibit, { theme: { mode }, user }, async (page) => {
    await takeSteps(exhibit, page)
    const [fault] = [...(await breaksIn(page)), ...(await leftOutIn(page))]
    if (fault !== undefined) throw new StepFault(fault)
    await rewind(page)
    return await page.screenshot({ animations: "disabled", caret: "hide" })
  })
}
