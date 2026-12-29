// The eight steps of a case, as a user or the application carries them out.

import type { Page } from "@playwright/test"

import type { Step } from "../../../../tools/contracts/types"
import type { Stage } from "./page"
import type { Strike } from "./parts"

/** The page of the runner puts it there. */
declare const stage: Stage

/** Why a case cannot go on. */
export class StepFault extends Error {}

type Steps = {
  [kind in keyof Step]-?: (what: NonNullable<Step[kind]>, page: Page, keep: boolean) => Promise<void>
}

const STEPS: Steps = {
  focus: async (part, page) => {
    await reach(part, page)
    if (!(await page.evaluate((part) => stage.focus(part), part)))
      throw new StepFault(`${part} cannot take the focus`)
    const found = await page.evaluate(() => stage.focusedPart())
    if (found !== part) throw new StepFault(`${part} did not take the focus, but ${found ?? "nothing"}`)
  },

  press: (part, page) => press(part, 0, page, false),

  hold: ({ part, ms }, page, keep) => press(part, ms, page, keep),

  hover: async (part, page) => {
    const { x, y } = await pointOf(part, page)
    await page.mouse.move(x, y)
  },

  key: async (key, page) => {
    try {
      await page.keyboard.press(key)
    } catch (error) {
      if (!/Unknown key/.test(String(error))) throw error
      throw new StepFault(`no keyboard has a key ${key}`)
    }
  },

  type: async (text, page) => {
    for (const letter of text) {
      await page.keyboard.type(letter)
      await page.evaluate(() => stage.draw())
    }
  },

  set: (options, page) => page.evaluate((options) => stage.set(options), options),

  wait: (ms, page) => page.evaluate((ms) => stage.wait(ms), ms),
}

/**
 * Carries out one step and draws what it changed, but lets no time go on after it. With `keep`, a part
 * that is held stays down: a picture shows it so.
 */
export async function take(step: Step, page: Page, keep = false): Promise<void> {
  const [kind, what] = Object.entries(step)[0] as [keyof Step, never]
  try {
    if (!Object.hasOwn(STEPS, kind)) throw new StepFault("the runner does not know this step")
    await STEPS[kind](what, page, keep)
  } catch (error) {
    if (error instanceof StepFault) throw new StepFault(`step ${JSON.stringify(step)}: ${error.message}`)
    throw error
  }
  await page.evaluate(() => stage.draw())
}

/** Where a step strikes a part that can be seen. A step waits for it only while something moves. */
async function reach(part: string, page: Page): Promise<Strike> {
  const at = await page.evaluate((part) => stage.reach(part), part)
  if (!at) throw new StepFault(`there is no part ${part} to be seen`)
  return at
}

/** The same for a step that needs the mouse there, and not another part in its way. */
async function pointOf(part: string, page: Page): Promise<{ x: number; y: number }> {
  const at = await reach(part, page)
  if ("under" in at) throw new StepFault(`${part} lies under ${at.under}`)
  return at
}

/** With the mouse, as a click. What lies over the part there and is no part itself gets it instead. */
async function press(part: string, ms: number, page: Page, keep: boolean): Promise<void> {
  const { x, y } = await pointOf(part, page)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.evaluate((ms) => (ms > 0 ? stage.wait(ms) : stage.draw()), ms)
  if (!keep) await page.mouse.up()
}
