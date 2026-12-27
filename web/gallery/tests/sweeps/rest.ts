// When nothing moves, nothing is drawn again (R15): an example at rest runs no animation, no timer and
// no frame callback.

import type { Browser } from "@playwright/test"

import type { Stage } from "../runner/page"
import { faultsOf, type Exhibit } from "./alone"

/** The page of the runner puts it there. */
declare const stage: Stage

/** A movement inside an SVG that has no end. The browser lists it nowhere. */
export const ENDLESS =
  ':is(animate, animateMotion, animateTransform):is([repeatCount="indefinite"], [repeatDur="indefinite"])'

/**
 * What keeps an example from resting, before its steps and after them. An empty list says that it rests.
 * One that moves for ever is left out.
 */
export async function unrestOf(browser: Browser, exhibit: Exhibit): Promise<string[]> {
  if (exhibit.example.moves) return []
  return await faultsOf(browser, exhibit, {}, async (page) => {
    const why = await page.evaluate(
      async (endless) =>
        (await stage.unrest()) ?? (document.querySelector(endless) ? "an animation" : undefined),
      ENDLESS,
    )
    return why === undefined ? [] : [`it does not come to rest: ${why} still runs after 30 s`]
  })
}
