// The picture of one example of the gallery: the example alone in its window, after its steps.

import type { Browser } from "@playwright/test"

import { StepFault } from "../runner/steps"
import { breaksIn, openAlone, takeSteps, type Exhibit } from "./alone"

export type Mode = "light" | "dark"

/** The picture as a PNG, with `scale` pixels to one px of the page. */
export async function pictureOf(
  browser: Browser,
  exhibit: Exhibit,
  { mode, scale = 1 }: { mode: Mode; scale?: number },
): Promise<Uint8Array> {
  const user = { colorScheme: mode, deviceScaleFactor: scale }
  return await openAlone(browser, exhibit, { theme: { mode }, user }, async (page) => {
    await takeSteps(exhibit, page)
    const [broken] = await breaksIn(page)
    if (broken !== undefined) throw new StepFault(broken)
    return await page.screenshot({ animations: "disabled", caret: "hide" })
  })
}
