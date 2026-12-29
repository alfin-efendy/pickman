// Runs one case of a contract: it mounts the component with the options of the case, takes the steps,
// lets all motion end and compares.

import type { Browser, BrowserContextOptions, Page } from "@playwright/test"

import type { Case } from "../../../../tools/contracts/types"
import { openBundle, type Bundle } from "./bundle"
import { compare } from "./expectations"
import type { Scene, Stage } from "./page"
import { StepFault, take } from "./steps"

/** The page of the runner puts it there. */
declare const stage: Stage

/** The window of a case that names none, on the web. */
const WINDOW = { width: 1200, height: 800 }

/** The colours and the clock of the user do not count, only what a case can say. */
const USER = { colorScheme: "light", locale: "en-GB", timezoneId: "UTC" } as const

type Around = Omit<Case, "it" | "do" | "expect">

/** The browser of the user, with the window and the setting for motion that a case asks for. */
export const userOf = ({ window, motion }: Pick<Around, "window" | "motion">): BrowserContextOptions => ({
  ...USER,
  viewport: window ?? WINDOW,
  reducedMotion: motion === "reduced" ? "reduce" : "no-preference",
})

/** Every key of a case. */
const KEYS = ["it", "with", "fixture", "window", "motion", "textScale", "do", "expect", "only"]

export type Asked = Pick<Scene, "contract" | "component" | "theme"> & { bundle: Bundle }

/**
 * Opens the page of one case and gives it to `use`. Nothing of the case before is left there. What a case
 * cannot say of the user, such as a denser screen, stands in `user`.
 */
export async function withStage<Result>(
  browser: Browser,
  { bundle, ...scene }: Asked,
  one: Around,
  use: (page: Page, wrong: string | undefined) => Promise<Result>,
  user: BrowserContextOptions = {},
): Promise<Result> {
  const context = await browser.newContext({ ...userOf(one), ...user })
  try {
    const page = await openBundle(context, bundle)
    if (one.textScale !== undefined)
      await page.addStyleTag({ content: `:root { font-size: ${one.textScale * 100}% }` })
    const wrong = await page.evaluate((asked) => stage.open(asked), {
      ...scene,
      ...(one.with && { options: one.with }),
      ...(one.fixture !== undefined && { fixture: one.fixture }),
    })
    return await use(page, wrong)
  } finally {
    await context.close()
  }
}

/** What breaks inside the page. A line of a stack says nothing to a reader of a case. */
export const errorsOf = async (page: Page) =>
  (await page.evaluate(() => stage.outcome().errors)).map((error) => error.replace(/\s*\n\s*/g, " ").trim())

/**
 * Runs a case on the component of its contract, and gives what differs from what it expects, one line
 * for each difference. An empty list says that it has passed.
 */
export async function runCase(browser: Browser, asked: Asked, one: Case): Promise<string[]> {
  const unknown = Object.keys(one).filter((key) => !KEYS.includes(key))
  const faults = unknown.map((key) => `the runner does not know the key ${key} of a case`)
  return await withStage(browser, asked, one, async (page, wrong) => {
    if (wrong !== undefined) return [...faults, wrong]
    try {
      for (const step of one.do) await take(step, page)
      if (!(await page.evaluate(() => stage.settle())))
        throw new StepFault("something still moves after 10 s. A loop is one of looping()")
      faults.push(...(await compare(one.expect, asked.contract, page)))
    } catch (error) {
      if (!(error instanceof StepFault)) throw error
      faults.push(error.message)
    }
    const broken = await errorsOf(page)
    // A component also has to go without a fault, and to leave nothing behind.
    const left = await page.evaluate(() => stage.close())
    const atEnd = (await errorsOf(page)).slice(broken.length)
    // What broke explains the rest, so it comes first.
    return [
      ...broken.map((error) => `it breaks down: ${error}`),
      ...atEnd.map((error) => `it breaks down when it is taken away: ${error}`),
      ...faults,
      ...(left.timers ? ["a timer still runs when it has been taken away"] : []),
      ...(left.frames ? ["it still asks for frames when it has been taken away"] : []),
    ]
  })
}
