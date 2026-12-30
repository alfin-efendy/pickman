// What a panel leaves behind (R20): it opens and closes 200 times, and then the page has as many listeners,
// timers, frames and elements as before.

import type { Browser, CDPSession, Page } from "@playwright/test"

import type { Stage } from "../runner/page"
import { StepFault } from "../runner/steps"
import { breaksIn, openAlone, type Exhibit } from "./alone"

/** The page of the runner puts it there. */
declare const stage: Stage

export const TIMES = 200

/** It closes in three ways, one after another. */
const WAYS = 3

/**
 * How often it opens before anything is counted: what is made once and kept is no leak. The last time it
 * closes in the same way as the last of the 200, because a browser holds on to what had the focus last.
 */
export const BEFORE = WAYS + (TIMES % WAYS)

/** Whether something on a page opens: every contract calls that option by this name. */
export const opens = ({ asked: { contract } }: Exhibit): boolean => Object.hasOwn(contract.options, "open")

/**
 * The example of a page in which the panel is opened, and none when there is nothing to open. The first one
 * is written by hand, and nobody can set its options.
 */
export const openedOf = (examples: readonly Exhibit[]): Exhibit | undefined =>
  examples.find((one) => opens(one) && !one.isByHand)

type Counts = {
  listeners: number
  "listeners asked for and not taken back": number
  timers: number
  frames: number
  elements: number
  "nodes in memory": number
}

/** `countAsked` puts it into the page. */
declare const asked: () => number

/**
 * Counts from now on how often something asks for a listener and does not take it back. A browser takes one and
 * the same listener only once, so its own number does not tell of a panel that adds it with each opening. Only
 * what stays on the page counts: the listeners of an element go with it.
 */
const countAsked = (page: Page) =>
  page.evaluate(() => {
    type Counted = Map<unknown, Map<string, number>>
    const all = new WeakMap<EventTarget, Counted>()
    const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype
    const wayOf = (type: string, options: unknown) =>
      `${type} ${typeof options === "object" && options !== null ? Boolean((options as EventListenerOptions).capture) : Boolean(options)}`

    function forget(target: EventTarget, hear: unknown, way: string) {
      const ways = all.get(target)?.get(hear)
      ways?.delete(way)
      if (ways?.size === 0) all.get(target)!.delete(hear)
    }
    EventTarget.prototype.addEventListener = function (type: string, hear: never, options?: unknown) {
      const { signal, once } = (
        typeof options === "object" && options !== null ? options : {}
      ) as AddEventListenerOptions
      // Without a target, a function of the window means the window.
      const target = this ?? window
      if (hear && !signal?.aborted && !once) {
        const way = wayOf(type, options)
        const of = all.get(target) ?? new Map<unknown, Map<string, number>>()
        const ways = of.get(hear) ?? new Map<string, number>()
        all.set(target, of.set(hear, ways.set(way, (ways.get(way) ?? 0) + 1)))
        if (signal) add.call(signal, "abort", () => forget(target, hear, way), { once: true })
      }
      return add.call(target, type, hear, options as never)
    }
    EventTarget.prototype.removeEventListener = function (type: string, hear: never, options?: unknown) {
      forget(this ?? window, hear, wayOf(type, options))
      return remove.call(this ?? window, type, hear, options as never)
    }
    const asked = () =>
      [window, visualViewport, document, ...document.querySelectorAll("*")]
        .flatMap((target) => [...((target && all.get(target)?.values()) || [])])
        .flatMap((ways) => [...ways.values()])
        .reduce((sum, times) => sum + times, 0)
    Object.assign(window, { asked })
  })

/** What is there now. What nobody holds any more is taken away before. Only Chromium can tell. */
async function count(page: Page, session: CDPSession): Promise<Counts> {
  await session.send("HeapProfiler.collectGarbage")
  const { metrics } = await session.send("Performance.getMetrics")
  const metric = (name: string) => metrics.find((one) => one.name === name)!.value
  const onThePage = await page.evaluate(() => ({
    ...stage.waiting(),
    elements: document.querySelectorAll("*").length,
  }))
  return {
    listeners: metric("JSEventListeners"),
    "listeners asked for and not taken back": await page.evaluate(() => asked()),
    ...onThePage,
    "nodes in memory": metric("Nodes"),
  }
}

/** Opens and closes it, in turn as the application, by Escape and by a press in the corner of the window. */
const openAndClose = (page: Page, times: number) =>
  page.evaluate(async (times) => {
    const elements = () => document.querySelectorAll("*").length
    const isOpen = () => stage.outcome().options["open"] === true
    const ways = [
      () => {},
      () => {
        const key = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
        ;(document.activeElement ?? document.body).dispatchEvent(key)
      },
      () => {
        const given = {
          bubbles: true,
          composed: true,
          pointerType: "mouse",
          isPrimary: true,
          clientX: 1,
          clientY: 1,
        }
        const there = document.elementFromPoint(1, 1) ?? document.body
        for (const name of ["pointerdown", "pointerup", "click"])
          there.dispatchEvent(new PointerEvent(name, given))
      },
    ]
    for (let time = 0; time < times; time++) {
      const closed = elements()
      await stage.set({ open: true })
      if (!(await stage.settle())) return "something still moves 10 s after it has opened"
      if (elements() <= closed) return "nothing opened when `open` was set"
      ways[time % ways.length]!()
      // Not every panel closes by each of them.
      if (isOpen()) await stage.set({ open: false })
      if (!(await stage.settle())) return "something still moves 10 s after it has closed"
    }
    return undefined
  }, times)

/** What there is more or less of when a panel has opened and closed 200 times. An empty list: nothing. */
export async function leaksOf(browser: Browser, exhibit: Exhibit): Promise<string[]> {
  const { with: given, ...example } = exhibit.example
  const closed = { ...exhibit, example: { ...example, with: { ...given, open: false } } }
  try {
    return await openAlone(browser, closed, {}, async (page) => {
      const session = await page.context().newCDPSession(page)
      await session.send("Performance.enable")
      await countAsked(page)
      const atFirst = await openAndClose(page, BEFORE)
      if (atFirst !== undefined) return [atFirst]
      const before = await count(page, session)
      const wrong = await openAndClose(page, TIMES)
      if (wrong !== undefined) return [wrong]
      const after = await count(page, session)
      const names = Object.keys(before) as (keyof Counts)[]
      return [
        ...names
          .filter((name) => after[name] !== before[name])
          .map((name) => `it had ${before[name]} ${name}, and has ${after[name]} after ${TIMES} openings`),
        ...(await breaksIn(page)),
      ]
    })
  } catch (error) {
    if (!(error instanceof StepFault)) throw error
    return [error.message]
  }
}
