// `test` for the browser tests of the controls. `open` gives the page of a component or of a composition
// from this folder, on the clock of a case. The user may have a touch screen.

import { test as base, type BrowserContext, type BrowserContextOptions, type Page } from "@playwright/test"

import type { Case, Contract } from "../../../../tools/contracts/types"
import { bundle, openBundle, type Bundle, type Rendered, type Which } from "../runner/bundle"
import { contracts, fileOf } from "../runner/kit-test"
import type { Scene, Stage } from "../runner/page"
import { errorsOf, userOf, withStage } from "../runner/runner"
import { onServer } from "../sweeps/on-server"
import type { ServerPage } from "./server"
import type { Waking } from "./wake"

declare const stage: Stage

/** What a composition may tell, and the parts in it. */
const composition: Contract = {
  name: "Composition",
  use: "Stands for an application.",
  platforms: { web: true, flutter: "Of the web alone.", egui: "Of the web alone." },
  options: {},
  events: {
    onPress: "The control is pressed.",
    onOther: "What stands beside it is pressed.",
    onSubmit: "The form is sent.",
  },
  parts: { control: {}, track: {}, thumb: {}, label: {}, other: {}, reset: {} },
  access: { role: "button" },
  cases: [],
}

type Around = Partial<Omit<Case, "it" | "do" | "expect">> &
  Pick<Scene, "theme"> & {
    /** Of the user, such as `FINGER`. */
    user?: BrowserContextOptions
  }

export type Open = <Result>(
  name: string,
  around: Around,
  use: (page: Page) => Promise<Result>,
) => Promise<Result>

/** A page from a server, and what lets its scripts take it over. Its time is that of the browser. */
type Sleeping = { page: Page; wake: () => Promise<void> }

type OnServer = { bundle: Bundle; rendered: Record<ServerPage, Rendered> }

/** Opens another page of the server, for a user whose browser may run no scripts. `head` comes behind its own. */
type FromServer = (name: ServerPage, user?: BrowserContextOptions, head?: string) => Promise<Sleeping>

type Fixtures = {
  open: Open
  /** Which Svelte a server and the scripts of its page have, both the same one. */
  svelte: Which
  served: OnServer
  asleep: Sleeping
  fromServer: FromServer
}

export const test = base.extend<
  Fixtures,
  { controls: Bundle; servedBy: (which: Which) => Promise<OnServer> }
>({
  svelte: ["newest", { option: true }],
  controls: [
    async ({ playwright: _ }, use) => await use(await bundle("tests/controls/page.ts")),
    { scope: "worker" },
  ],
  open: async ({ browser, controls }, use) =>
    await use((name, { theme, user, ...around }, take) => {
      const contract = contracts.find((one) => one.name === name)
      const asked = {
        bundle: controls,
        contract: contract ?? composition,
        component: contract ? fileOf(contract) : name,
        ...(theme && { theme }),
      }
      const use = async (page: Page, wrong: string | undefined) => {
        if (wrong !== undefined) throw new Error(wrong)
        const result = await take(page)
        const broken = await errorsOf(page)
        if (broken.length > 0) throw new Error(`it breaks down: ${broken.join("; ")}`)
        return result
      }
      return withStage(browser, asked, around, use, user)
    }),
  servedBy: [
    async ({ playwright: _ }, use) => {
      const made = new Map<Which, Promise<OnServer>>()
      const make = async (which: Which): Promise<OnServer> => {
        const [scripts, { renderControls }] = await Promise.all([
          bundle("tests/controls/wake.ts", which),
          onServer<typeof import("./server")>("tests/controls/server.ts", which),
        ])
        const [controls, popovers] = [await renderControls("controls"), await renderControls("popovers")]
        return { bundle: scripts, rendered: { controls, popovers } }
      }
      await use((which) => {
        if (!made.has(which)) made.set(which, make(which))
        return made.get(which)!
      })
    },
    { scope: "worker" },
  ],
  // The first test of each Svelte builds the page, which takes no time from the test itself.
  served: [async ({ servedBy, svelte }, use) => await use(await servedBy(svelte)), { timeout: 120_000 }],
  fromServer: async ({ browser, served }, use) => {
    const contexts: BrowserContext[] = []
    await use(async (name, user = {}, head = "") => {
      const context = await browser.newContext({ ...userOf({}), ...user })
      contexts.push(context)
      const rendered = served.rendered[name]
      const page = await openBundle(context, served.bundle, { ...rendered, head: rendered.head + head })
      return { page, wake: () => page.evaluate(() => (window as never as Waking).wake()) }
    })
    for (const context of contexts) await context.close()
  },
  asleep: async ({ fromServer }, use) => await use(await fromServer("controls")),
})

/** A user whose screen takes a finger. */
export const FINGER: BrowserContextOptions = { hasTouch: true }

/** Draws what an event has changed, without any time. */
export const draw = (page: Page) => page.evaluate(() => stage.draw())
export const wait = (page: Page, ms: number) => page.evaluate((ms) => stage.wait(ms), ms)
export const settle = (page: Page) => page.evaluate(() => stage.settle())
/**
 * Whether the page rests without any time: nothing moves then. An observer of the browser may tell of a new size only
 * after the page is drawn, on a busy machine later still, and one more look follows. What asks again and again never rests.
 */
export const isAtRest = (page: Page) =>
  page.evaluate(async () => {
    for (let round = 0; round < 10; round++) {
      if (!stage.asksForFrames()) return true
      await stage.draw()
    }
    return false
  })
export const set = (page: Page, options: Record<string, unknown>) =>
  page.evaluate(async (options) => {
    await stage.set(options)
    await stage.draw()
  }, options)
export const events = (page: Page) => page.evaluate(() => stage.outcome().events)
export const optionsNow = (page: Page) => page.evaluate(() => stage.outcome().options)

export type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number }

export const boxOf = (page: Page, part: string): Promise<Box> =>
  page.evaluate((part) => {
    const { left, top, right, bottom, width, height } = stage.partCalled(part)!.getBoundingClientRect()
    return { left, top, right, bottom, width, height }
  }, part)

export const middleOf = async (page: Page, part: string) => {
  const { left, top, width, height } = await boxOf(page, part)
  return { x: left + width / 2, y: top + height / 2 }
}

/** The mouse at a point, with what the page draws there. */
export async function mouseTo(page: Page, { x, y }: { x: number; y: number }) {
  await page.mouse.move(x, y)
  await draw(page)
}

/** Computed values of a part. */
export const styleOf = (page: Page, part: string, ...names: string[]): Promise<string[]> =>
  page.evaluate(
    ([part, names]) => {
      const style = getComputedStyle(stage.partCalled(part)!)
      return names.map((name) => style.getPropertyValue(name))
    },
    [part, names] as const,
  )

/** The states of section 1 that a part shows, such as `["hover", "pressed"]`. */
export const statesOf = (page: Page, part = "control"): Promise<string[]> =>
  page.evaluate(
    (part) =>
      Object.keys((stage.partCalled(part) as HTMLElement).dataset)
        .filter((name) => /^state[A-Z]/.test(name))
        .map((name) => name.slice("state".length).toLowerCase())
        .sort(),
    part,
  )

/** The colour of a token on this page, as the browser writes it. */
export const colorOf = (page: Page, token: string): Promise<string> =>
  page.evaluate((token) => {
    const probe = document.createElement("i")
    probe.style.color = `var(--pm-color-${token})`
    document.body.append(probe)
    const { color } = getComputedStyle(probe)
    probe.remove()
    return color
  }, token)

/** The keys that bring the caret to the end of its line and of the text. On a Mac, End scrolls and leaves it there. */
const isMac = process.platform === "darwin"
export const LINE_START = isMac ? "Meta+ArrowLeft" : "Home"
export const LINE_END = isMac ? "Meta+ArrowRight" : "End"
export const TEXT_END = isMac ? "Meta+ArrowDown" : "Control+End"

type Point = { x: number; y: number }

/** A finger that goes where it is told. Only Chromium lets a test do so. */
export async function finger(page: Page) {
  const session = await page.context().newCDPSession(page)
  const send = async (type: "touchStart" | "touchMove" | "touchEnd", at?: Point) => {
    await session.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [at] : [] })
    await draw(page)
  }
  return {
    down: (at: Point) => send("touchStart", at),
    move: (at: Point) => send("touchMove", at),
    up: () => send("touchEnd"),
  }
}

export { expect } from "@playwright/test"
