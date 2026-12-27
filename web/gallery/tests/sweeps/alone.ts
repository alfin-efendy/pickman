// One example of the gallery alone in its window, in the page and on the clock of the cases. The
// pictures and the sweeps all look at an example this way.

import type { Browser, BrowserContextOptions, Page } from "@playwright/test"

import type { Example } from "../../../../tools/contracts/types"
import type { Scene, Stage } from "../runner/page"
import { errorsOf, withStage, type Asked } from "../runner/runner"
import { StepFault, take } from "../runner/steps"

/** The page of the runner puts it there. */
declare const stage: Stage

/** An example with all that it takes to open it. */
export type Exhibit = {
  /** The name of its page. */
  page: string
  example: Omit<Example, "only">
  asked: Omit<Asked, "theme">
  /** The first example of a component stands in a file of its own, so no step sets its options. */
  isByHand: boolean
}

type Around = { theme?: Scene["theme"]; textScale?: number; user?: BrowserContextOptions }

/** What is wrong with an example, as far as one look at its page tells. */
export type Look = (page: Page) => Promise<string[]>

/**
 * Opens an example before its steps and gives its page to `use`. All motion has ended, but of one that
 * moves for ever no time has passed.
 */
export async function openAlone<Result>(
  browser: Browser,
  exhibit: Exhibit,
  { theme, textScale, user }: Around,
  use: (page: Page) => Promise<Result>,
): Promise<Result> {
  const { with: given, fixture, window } = exhibit.example
  const scale = textScale ?? exhibit.example.textScale
  return await withStage(
    browser,
    { ...exhibit.asked, ...(theme && { theme }) },
    {
      ...(given && { with: given }),
      ...(fixture !== undefined && { fixture }),
      ...(window && { window }),
      ...(scale !== undefined && { textScale: scale }),
    },
    async (page, wrong) => {
      if (wrong !== undefined) throw new StepFault(wrong)
      await settle(exhibit, page)
      return await use(page)
    },
    user,
  )
}

async function settle({ example }: Exhibit, page: Page): Promise<void> {
  if (example.moves || (await page.evaluate(() => stage.settle()))) return
  throw new StepFault("something still moves after 10 s. An example that moves for ever has `moves`")
}

/** Takes the steps of an example and lets its motion end. What the last step holds down stays down. */
export async function takeSteps(exhibit: Exhibit, page: Page): Promise<void> {
  const steps = exhibit.example.do ?? []
  for (const [index, step] of steps.entries()) {
    if (step.set && exhibit.isByHand)
      throw new StepFault("the first example of a page is written by hand, so no step sets its options")
    await take(step, page, index === steps.length - 1)
  }
  if (steps.length > 0) await settle(exhibit, page)
}

/** Whatever broke in the page since it was opened. */
export const breaksIn = async (page: Page): Promise<string[]> =>
  (await errorsOf(page)).map((error) => `it breaks down: ${error}`)

/**
 * What `look` finds wrong with an example, each time from its start: before its steps and after them.
 * What is wrong both times is named once.
 */
export async function faultsOf(
  browser: Browser,
  exhibit: Exhibit,
  around: Around,
  look: Look,
): Promise<string[]> {
  const faults: string[] = []
  for (const isAfter of exhibit.example.do?.length ? [false, true] : [false]) {
    try {
      const found = await openAlone(browser, exhibit, around, async (page) => {
        if (isAfter) await takeSteps(exhibit, page)
        return [...(await look(page)), ...(await breaksIn(page))]
      })
      faults.push(
        ...found
          .filter((fault) => !faults.includes(fault))
          .map((fault) => (isAfter ? `${fault}, after its steps` : fault)),
      )
    } catch (error) {
      if (!(error instanceof StepFault)) throw error
      if (!faults.includes(error.message)) faults.push(error.message)
    }
  }
  return faults
}
