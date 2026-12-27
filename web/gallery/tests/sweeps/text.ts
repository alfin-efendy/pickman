// Text follows the size that the user has set (R12): at 200% every text is twice as large, none is cut
// and nothing is wider than the window.

import type { Browser } from "@playwright/test"

import { faultsOf, type Exhibit } from "./alone"
import type { Sight } from "./in-page"
import { lookInto } from "./sight"

/** `lookInto` puts it into the page. */
declare const sight: Sight

/**
 * What of an example does not grow with the text or finds no room there, before its steps and after them.
 * An empty list says that all of it does.
 */
export async function cutsOf(browser: Browser, exhibit: Exhibit, textScale = 2): Promise<string[]> {
  // An example that asks for a still larger text gets it.
  const scale = Math.max(textScale, exhibit.example.textScale ?? 1)
  return await faultsOf(browser, exhibit, { textScale: scale }, async (page) => {
    await lookInto(page)
    return await page.evaluate((scale) => sight.faultsOfTexts(scale), scale)
  })
}
