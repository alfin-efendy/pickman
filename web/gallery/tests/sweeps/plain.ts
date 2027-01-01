// Every component can be read without JavaScript (R23), in the colours of the system from the first
// paint on (R11): a page that a server has rendered shows the same texts as one on which scripts run.

import type { Browser, BrowserContextOptions, Page } from "@playwright/test"

import { alphaToByte, contrast, over, type Rgb } from "../../../svelte/src/behavior/accent"
import { openBundle, type Bundle, type Rendered } from "../runner/bundle"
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

/** A server with another Svelte than the page with scripts, and the bundle that has its styles. */
export type Server = { render: Render; bundle: Bundle }

/** The texts of a page as it came from the server, on which no script runs. */
async function textsWithoutScripts(
  browser: Browser,
  { example }: Exhibit,
  bundle: Bundle,
  { head, body }: Rendered,
  user: BrowserContextOptions,
): Promise<Shown[]> {
  const context = await browser.newContext({ ...userOf(example), ...user, javaScriptEnabled: false })
  try {
    const size = `<style>:root { font-size: ${(example.textScale ?? 1) * 100}% }</style>`
    return await textsAtTheEnd(await openBundle(context, bundle, { head: head + size, body }))
  } finally {
    await context.close()
  }
}

const colorsOf = ({ color, around, on = around }: Shown) => `${color} on ${on}`

/** A colour as a page tells it. One in another form, such as `oklch(…)`, is not measured. */
function rgbOf(color: string): Rgb | undefined {
  const all = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(color)?.slice(1)
  if (!all) return undefined
  const [r, g, b] = all.map(Number) as [number, number, number]
  return { r, g, b, a: alphaToByte(Number(all[3] ?? 1)) }
}

/** Whether a text stands out from the fill that one sees behind it, by as much as WCAG 2.2 asks. */
function canBeRead({ color, on = "" }: Shown): boolean {
  const [text, fill] = [rgbOf(color), rgbOf(on)]
  return !text || !fill || fill.a < 255 || contrast(over(text, fill), fill) >= 4.5
}

/**
 * Whether a text looks the same without JavaScript. What a script puts behind it may be missing, as the
 * highlight of a row, but not a pill without which nobody can read it.
 */
function looksTheSame(usual: Shown, plain: Shown): boolean {
  if (usual.color !== plain.color) return false
  if (usual.on === undefined || plain.on === undefined || usual.on === plain.on) return true
  return usual.around === plain.around && canBeRead(plain)
}

/** What of the texts with JavaScript is missing or looks different without it. */
function differences(usual: Shown[], plain: Shown[]): string[] {
  const left = [...plain]
  return usual.flatMap((text) => {
    const what = `the ${text.kind} "${text.words}"`
    const same = left.filter(({ kind, words }) => kind === text.kind && words === text.words)
    const found = same.find((one) => one.cut === text.cut && looksTheSame(text, one)) ?? same[0]
    if (!found) return [`${what} is not there without JavaScript`]
    left.splice(left.indexOf(found), 1)
    if (found.cut !== undefined && found.cut !== text.cut) return [`${what} ${found.cut} without JavaScript`]
    if (looksTheSame(text, found)) return []
    return [`${what} is ${colorsOf(found)} without JavaScript, and ${colorsOf(text)} with it`]
  })
}

/**
 * What of an example can only be read once JavaScript runs, in light and in dark. An empty list says that
 * a page from a server shows all of its texts. It is looked at before its steps, which need a script.
 * What only a server with the `oldest` Svelte leaves out is said so.
 */
export async function missingWithoutScripts(
  browser: Browser,
  exhibit: Exhibit,
  render: Render,
  oldest?: Server,
): Promise<string[]> {
  const { asked, example } = exhibit
  const scene = {
    contract: asked.contract,
    component: asked.component,
    ...(example.fixture !== undefined && { fixture: example.fixture }),
    ...(example.with && { options: example.with }),
  }
  const faults: string[] = []
  const pages: { rendered: Rendered; bundle: Bundle; by: string }[] = []
  const servers = [{ render, bundle: asked.bundle, by: "" }]
  if (oldest) servers.push({ ...oldest, by: ", with the oldest Svelte" })
  for (const { render, bundle, by } of servers)
    try {
      pages.push({ rendered: await render(scene), bundle, by })
    } catch (error) {
      const fault = `a server cannot render it: ${error instanceof Error ? error.message : String(error)}`
      if (!faults.includes(fault)) faults.push(fault + by)
    }
  if (pages.length === 0) return faults
  for (const colorScheme of ["light", "dark"] as const) {
    try {
      const usual = await openAlone(browser, exhibit, { user: { colorScheme } }, textsOn)
      for (const { rendered, bundle, by } of pages) {
        const plain = await textsWithoutScripts(browser, exhibit, bundle, rendered, { colorScheme })
        const known = [...faults]
        const found = differences(usual, plain).map((fault) => `${fault}, in ${colorScheme}`)
        faults.push(...found.filter((fault) => !known.includes(fault)).map((fault) => fault + by))
      }
    } catch (error) {
      if (!(error instanceof StepFault)) throw error
      if (!faults.includes(error.message)) faults.push(error.message)
    }
  }
  return faults
}
