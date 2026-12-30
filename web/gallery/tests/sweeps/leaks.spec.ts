// Trial pages for the sweep that opens and closes a panel 200 times: each leaves one thing behind.

import { BEFORE, leaksOf, openedOf, opens, TIMES } from "./leaks"
import { expect, test } from "./trial/trial"

// Each opens 200 times, in a page that draws.
test.describe.configure({ mode: "parallel", timeout: 120_000 })

test.describe("a panel leaves something behind", () => {
  test("a listener for each opening, on the window", async ({ browser, trial }) => {
    const opens = () => window.addEventListener("resize", () => {})
    const [fault, ...others] = await leaksOf(browser, trial({ opens }))
    const [, before, after] = /^it had (\d+) listeners, and has (\d+) after 200 openings$/.exec(fault!)!
    expect(Number(after) - Number(before)).toBe(TIMES)
    expect(others).toEqual([])
  })

  test("a timer that is still to come", async ({ browser, trial }) => {
    const opens = () => void setTimeout(() => {}, 1e9)
    expect(await leaksOf(browser, trial({ opens }))).toEqual([
      `it had ${BEFORE} timers, and has ${BEFORE + TIMES} after 200 openings`,
    ])
  })

  test("an element on the page", async ({ browser, trial }) => {
    const opens = () => void document.body.append(document.createElement("i"))
    expect(await leaksOf(browser, trial({ opens }))).toEqual([
      expect.stringMatching(/^it had \d+ elements, and has \d+ after 200 openings$/),
      expect.stringMatching(/^it had \d+ nodes in memory, and has \d+ after 200 openings$/),
    ])
  })

  test("its own element, held in memory", async ({ browser, trial }) => {
    const opens = (panel: HTMLElement) => {
      const { kept } = window as never as { kept?: HTMLElement[] }
      Object.assign(window, { kept: [...(kept ?? []), panel] })
    }
    expect(await leaksOf(browser, trial({ opens }))).toEqual([
      expect.stringMatching(/^it had \d+ nodes in memory, and has \d+ after 200 openings$/),
    ])
  })

  test("a movement that never ends", async ({ browser, trial }) => {
    const opens = () =>
      void requestAnimationFrame(function frame() {
        requestAnimationFrame(frame)
      })
    expect(await leaksOf(browser, trial({ opens }))).toEqual([
      "something still moves 10 s after it has opened",
    ])
  })
})

test("a panel that takes back all that it began leaves nothing behind", async ({ browser, trial }) => {
  const opens = () => {
    const hear = () => {}
    window.addEventListener("resize", hear)
    const timer = setTimeout(hear, 1e9)
    return () => {
      window.removeEventListener("resize", hear)
      clearTimeout(timer)
    }
  }
  expect(await leaksOf(browser, trial({ opens }))).toEqual([])
})

test("the first example of a page is not taken, nor one without something to open", ({ trial }) => {
  const one = trial({})
  expect(openedOf([{ ...one, isByHand: true }, one])).toBe(one)
  expect(openedOf([{ ...one, isByHand: true }])).toBeUndefined()
  const { open: _, ...options } = one.asked.contract.options
  const without = { ...one, asked: { ...one.asked, contract: { ...one.asked.contract, options } } }
  expect([opens(one), opens(without)]).toEqual([true, false])
  expect(openedOf([without])).toBeUndefined()
})
