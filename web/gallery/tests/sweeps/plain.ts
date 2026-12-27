// Every component can be read without JavaScript (R23), in the colours of the system from the first
// paint on (R11): a page that a server has rendered shows the same texts as one on which scripts run.

import type { Browser, BrowserContextOptions, Page } from "@playwright/test"

import { openBundle, type Rendered } from "../runner/bundle"
import { userOf } from "../runner/runner"
import { StepFault } from "../runner/steps"
import { openAlone, type Exhibit } from "./alone"
import type { Sight } from "./in-page"
import type { Render } from "./render"
import { lookInto } from "./sight"
import type { Shown } from "./texts"

/** `lookInto` puts it into the page. */
declare const sight: Sight

async function textsOn(page: Page): Promise<Shown[]> {
  await lookInto(page)
  return await page.evaluate(() => sight.textsShown())
}

/** The same where no clock of the cases runs: what the stylesheet moves needs no script to end. */
async function textsAtTheEnd(page: Page): Promise<Shown[]> {
  await lookInto(page)
  return await page.evaluate(() => {
    sight.endMotion()
    return sight.textsShown()
  })
}

/** The texts of a page as it came from the server, on which no script runs. */
async function textsWithoutScripts(
  browser: Browser,
  { asked, example }: Exhibit,
  { head, body }: Rendered,
  user: BrowserContextOptions,
): Promise<Shown[]> {
  const context = await browser.newContext({ ...userOf(example), ...user, javaScriptEnabled: false })
  try {
    const size = `<style>:root { font-size: ${(example.textScale ?? 1) * 100}% }</style>`
    return await textsAtTheEnd(await openBundle(context, asked.bundle, { head: head + size, body }))
  } finally {
    await context.close()
  }
}

const colorsOf = ({ color, on }: Shown) => `${color} on ${on}`

/** What of the texts with JavaScript is missing or looks different without it. */
function differences(usual: Shown[], plain: Shown[]): string[] {
  const left = [...plain]
  return usual.flatMap((text) => {
    const what = `the ${text.kind} "${text.words}"`
    const same = left.filter(({ kind, words }) => kind === text.kind && words === text.words)
    const found = same.find((one) => one.cut === text.cut && colorsOf(one) === colorsOf(text)) ?? same[0]
    if (!found) return [`${what} is not there without JavaScript`]
    left.splice(left.indexOf(found), 1)
    if (found.cut !== undefined && found.cut !== text.cut) return [`${what} ${found.cut} without JavaScript`]
    if (colorsOf(found) === colorsOf(text)) return []
    return [`${what} is ${colorsOf(found)} without JavaScript, and ${colorsOf(text)} with it`]
  })
}

/**
 * What of an example can only be read once JavaScript runs, in light and in dark. An empty list says that
 * a page from a server shows all of its texts. It is looked at before its steps, which need a script.
 */
export async function missingWithoutScripts(
  browser: Browser,
  exhibit: Exhibit,
  render: Render,
): Promise<string[]> {
  const { asked, example } = exhibit
  let rendered: Rendered
  try {
    rendered = await render({
      contract: asked.contract,
      component: asked.component,
      ...(example.fixture !== undefined && { fixture: example.fixture }),
      ...(example.with && { options: example.with }),
    })
  } catch (error) {
    return [`a server cannot render it: ${error instanceof Error ? error.message : String(error)}`]
  }
  const faults: string[] = []
  for (const colorScheme of ["light", "dark"] as const) {
    try {
      const usual = await openAlone(browser, exhibit, { user: { colorScheme } }, textsOn)
      const plain = await textsWithoutScripts(browser, exhibit, rendered, { colorScheme })
      faults.push(...differences(usual, plain).map((fault) => `${fault}, in ${colorScheme}`))
    } catch (error) {
      if (!(error instanceof StepFault)) throw error
      if (!faults.includes(error.message)) faults.push(error.message)
    }
  }
  return faults
}
