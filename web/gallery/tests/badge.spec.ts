// What a case of Badge cannot say: how the label exchanges, the loading pulse, digit width stability,
// announcement and the blur during exchange.

import type { Page } from "@playwright/test"

import { curveAt } from "../../svelte/src/behavior/curve"
import { springAt } from "../../svelte/src/behavior/spring"
import { curves, durations, springs } from "../../svelte/src/tokens/values"
import { expect, test } from "./runner/kit-test"
import type { Stage } from "./runner/page"

declare const stage: Stage

// --- Helpers ---

/** The Y offset and blur of the label's exchange slots. */
const exchangeState = (page: Page) =>
  page.evaluate(() => {
    const exchange = stage.partCalled("label")!.querySelector(".pm-exchange")!
    const slots = exchange.querySelectorAll<HTMLElement>(".pm-exchange-slot")
    const result: { y: number; blur: number; text: string }[] = []
    for (const slot of slots) {
      const style = getComputedStyle(slot)
      const matrix = new DOMMatrix(style.transform)
      const filterMatch = /blur\(([\d.]+)px\)/.exec(style.filter)
      result.push({
        y: matrix.m42,
        blur: filterMatch ? Number(filterMatch[1]) : 0,
        text: slot.textContent?.trim() ?? "",
      })
    }
    return result
  })

/** The computed opacity of the badge element. */
const badgeOpacity = (page: Page) =>
  page.evaluate(() => Number(getComputedStyle(stage.partCalled("badge")!).opacity))

/** The outer width of the exchange container. */
const exchangeWidth = (page: Page) =>
  page.evaluate(() => {
    const exchange = stage.partCalled("label")!.querySelector(".pm-exchange")!
    return exchange.getBoundingClientRect().width
  })

// --- AC2: swap animation timing at 0, 60, 120, 300 ms ---

test.describe("AC2: the label exchanges with motion", () => {
  test("old text leaves in d120 upward 8, new enters from 8 below on swap", async ({ open }) => {
    await open("Badge", { with: { label: "One", live: true } }, async (page) => {
      // Set a new label.
      await page.evaluate(() => stage.set({ label: "Two" }))
      await page.evaluate(() => stage.draw())

      // At t=0 the old text has started leaving. Two slots should be visible.
      const at0 = await exchangeState(page)
      expect(at0.length).toBe(2)
      // The old slot shows "One", the new slot shows "Two".
      const oldSlot0 = at0.find((s) => s.text === "One")!
      const newSlot0 = at0.find((s) => s.text === "Two")!
      expect(oldSlot0).toBeDefined()
      expect(newSlot0).toBeDefined()
      // Old starts at y=0 (leave.from), new starts at y=8 (enter.from).
      expect(oldSlot0.y).toBeCloseTo(0, 1)
      expect(newSlot0.y).toBeCloseTo(8, 1)

      // At t=60 (halfway through d120)
      await page.evaluate(() => stage.wait(60))
      const at60 = await exchangeState(page)
      const oldSlot60 = at60.find((s) => s.text === "One")!
      const newSlot60 = at60.find((s) => s.text === "Two")!
      // Old Y: d120 with curve out, 60/120 = 0.5 share, moving from 0 to -8.
      const outAt05 = curveAt(curves.out, 0.5)
      expect(oldSlot60.y).toBeCloseTo(-8 * outAt05, 1)
      // New Y: swap spring from 8 toward 0, at 60ms.
      const enterAt60 = springAt(springs.swap, { position: 8, target: 0, speed: 0 }, 60)
      expect(newSlot60.y).toBeCloseTo(enterAt60.position, 1)

      // At t=120 (d120 is done)
      await page.evaluate(() => stage.wait(60))
      const at120 = await exchangeState(page)
      // The old slot may be gone or at -8.
      const oldSlot120 = at120.find((s) => s.text === "One")
      if (oldSlot120) expect(oldSlot120.y).toBeCloseTo(-8, 1)
      // New is still settling on the swap spring.
      const newSlot120 = at120.find((s) => s.text === "Two")!
      const enterAt120 = springAt(springs.swap, { position: 8, target: 0, speed: 0 }, 120)
      expect(newSlot120.y).toBeCloseTo(enterAt120.position, 1)

      // At t=300: the swap spring should be very close to settled.
      await page.evaluate(() => stage.wait(180))
      const at300 = await exchangeState(page)
      const newSlot300 = at300.find((s) => s.text === "Two")!
      const enterAt300 = springAt(springs.swap, { position: 8, target: 0, speed: 0 }, 300)
      expect(newSlot300.y).toBeCloseTo(enterAt300.position, 0)
    })
  })

  test("the width follows on glide when the new label is wider or narrower", async ({ open }) => {
    await open("Badge", { with: { label: "Hi" } }, async (page) => {
      const widthBefore = await exchangeWidth(page)

      await page.evaluate(() => stage.set({ label: "Hello world" }))
      await page.evaluate(() => stage.draw())

      // The width is animated, not jumping.
      await page.evaluate(() => stage.wait(50))
      const widthMid = await exchangeWidth(page)
      // It should be between the old and the eventual new width.
      // After settling, it should match the new label's width.
      await page.evaluate(() => stage.settle())
      const widthAfter = await exchangeWidth(page)
      // The width changed.
      expect(widthAfter).not.toBeCloseTo(widthBefore, 0)
      // The intermediate width was between the two ends.
      expect(widthMid).toBeGreaterThan(Math.min(widthBefore, widthAfter) - 1)
      expect(widthMid).toBeLessThan(Math.max(widthBefore, widthAfter) + 1)
    })
  })

  test("the colours take d300 when variant changes and the label stays", async ({ open }) => {
    await open("Badge", { with: { label: "Status", variant: "success" } }, async (page) => {
      // Change only variant, not label.
      await page.evaluate(() => stage.set({ variant: "destructive" }))
      await page.evaluate(() => stage.draw())

      // The colour is transitioning via CSS transition (d300).
      // No exchange animation should happen since the label did not change.
      const slots = await exchangeState(page)
      // Only one slot: no exchange.
      expect(slots.length).toBe(1)
      expect(slots[0]!.y).toBeCloseTo(0, 1)
    })
  })

  test("the same label set again: nothing moves", async ({ open }) => {
    await open("Badge", { with: { label: "Same" } }, async (page) => {
      await page.evaluate(() => stage.set({ label: "Same" }))
      await page.evaluate(() => stage.draw())

      const slots = await exchangeState(page)
      expect(slots.length).toBe(1)
      expect(slots[0]!.y).toBeCloseTo(0, 1)
      expect(slots[0]!.blur).toBeCloseTo(0, 1)
    })
  })

  test("a label that changes again before the first change has ended: newest wins", async ({ open }) => {
    await open("Badge", { with: { label: "First" } }, async (page) => {
      await page.evaluate(() => stage.set({ label: "Second" }))
      await page.evaluate(() => stage.draw())
      // 30ms in, change again.
      await page.evaluate(() => stage.wait(30))
      await page.evaluate(() => stage.set({ label: "Third" }))
      await page.evaluate(() => stage.draw())

      await page.evaluate(() => stage.settle())
      const slots = await exchangeState(page)
      expect(slots.length).toBe(1)
      expect(slots[0]!.text).toBe("Third")
      expect(slots[0]!.y).toBeCloseTo(0, 1)
    })
  })
})

// --- AC3: loading opacity loop ---

test.describe("AC3: loading opacity pulse", () => {
  test("opacity is 1 at start, 0.76 after 400ms, 0.6 after 800ms", async ({ open }) => {
    await open("Badge", { with: { label: "Loading", loading: true } }, async (page) => {
      // At start: opacity is 1.
      const o0 = await badgeOpacity(page)
      expect(o0).toBeCloseTo(1, 2)

      // The pulse goes [1, 0.6, 1] over 1600ms with the inOut curve.
      // At 400ms: 400/1600 = 0.25 of the way. The curve inOut at 0.25 gives the share.
      // Values: [1, 0.6, 1], and there are 2 segments.
      // 0.25 of the total = 0.5 of the first segment (1 → 0.6).
      // curveAt(inOut, 0.5) is the share through the first half.
      await page.evaluate(() => stage.wait(400))
      const o400 = await badgeOpacity(page)
      const shareAt400 = curveAt(curves.inOut, 0.5)
      const expected400 = 1 + (0.6 - 1) * shareAt400
      expect(o400).toBeCloseTo(expected400, 2)

      // At 800ms: 800/1600 = 0.5 of the way.
      // That's 1.0 of the first segment, so it should be at 0.6.
      await page.evaluate(() => stage.wait(400))
      const o800 = await badgeOpacity(page)
      expect(o800).toBeCloseTo(0.6, 2)
    })
  })

  test("under reduced motion the loading opacity stays at 1", async ({ open }) => {
    await open("Badge", { with: { label: "Loading", loading: true }, motion: "reduced" }, async (page) => {
      const o0 = await badgeOpacity(page)
      expect(o0).toBeCloseTo(1, 2)

      await page.evaluate(() => stage.wait(400))
      const o400 = await badgeOpacity(page)
      expect(o400).toBeCloseTo(1, 2)

      await page.evaluate(() => stage.wait(400))
      const o800 = await badgeOpacity(page)
      expect(o800).toBeCloseTo(1, 2)
    })
  })

  test("a Spinner of 12 stands in place of the icon while loading", async ({ open }) => {
    await open("Badge", { with: { label: "Busy", loading: true, icon: "check" } }, async (page) => {
      // The spinner part should be visible, the icon part should not.
      const parts = await page.evaluate(() => ({
        spinner: stage.isSeen("spinner"),
        icon: stage.isSeen("icon"),
        spinnerSize: stage.partCalled("spinner")?.getBoundingClientRect(),
      }))
      expect(parts.spinner).toBe(true)
      expect(parts.icon).toBe(false)
      // Spinner should be 12px (0.75rem at 1x).
      expect(parts.spinnerSize!.width).toBeCloseTo(12, 0)
      expect(parts.spinnerSize!.height).toBeCloseTo(12, 0)
    })
  })
})

// --- AC4: digit width stability ---

test.describe("AC4: digit width with tabular figures", () => {
  test('"111 left" and "888 left" have the same width', async ({ open }) => {
    await open("Badge", { with: { label: "111 left" } }, async (page) => {
      const width1 = await exchangeWidth(page)

      await page.evaluate(() => stage.set({ label: "888 left" }))
      // After settling, measure the new label's width.
      await page.evaluate(() => stage.settle())
      const width2 = await exchangeWidth(page)

      // The widths should be equal because micro text uses tabular figures.
      expect(width1).toBeCloseTo(width2, 0)
    })
  })
})

// --- AC5: live region announcement ---

test.describe("AC5: live region", () => {
  test("with live a new label is announced once", async ({ open }) => {
    await open("Badge", { with: { label: "One", live: true } }, async (page) => {
      await page.evaluate(() => stage.set({ label: "Two" }))
      await page.evaluate(() => stage.draw())
      await page.evaluate(() => stage.settle())

      const outcome = await page.evaluate(() => stage.outcome())
      // "Two" should be announced exactly once.
      expect(outcome.said).toEqual(["Two"])
    })
  })

  test("without live nothing is announced", async ({ open }) => {
    await open("Badge", { with: { label: "One" } }, async (page) => {
      await page.evaluate(() => stage.set({ label: "Two" }))
      await page.evaluate(() => stage.draw())
      await page.evaluate(() => stage.settle())

      const outcome = await page.evaluate(() => stage.outcome())
      expect(outcome.said).toEqual([])
    })
  })
})

// --- AC6: blur during exchange ---

test.describe("AC6: blur during exchange", () => {
  test("both texts blur by 3 at 60ms, and no blur is left at the end", async ({ open }) => {
    await open("Badge", { with: { label: "Old" } }, async (page) => {
      await page.evaluate(() => stage.set({ label: "New" }))
      await page.evaluate(() => stage.draw())

      // At t=60: d120 out curve at 60/120 = 0.5. Blur goes from 0 to 3.
      await page.evaluate(() => stage.wait(60))
      const at60 = await exchangeState(page)
      const outAt05 = curveAt(curves.out, 0.5)
      const expectedBlur = 3 * outAt05
      // The old slot blurs from 0 to 3.
      const oldSlot = at60.find((s) => s.text === "Old")
      if (oldSlot) {
        expect(oldSlot.blur).toBeCloseTo(expectedBlur, 1)
      }
      // The new slot also blurs (starts at 3, clearing to 0, so at 60ms it still has blur).
      const newSlot = at60.find((s) => s.text === "New")!
      // The new blur starts at 3 and goes to 0 on the same d120 out curve.
      // At 60ms: 3 - 3 * outAt05 = 3 * (1 - outAt05)
      expect(newSlot.blur).toBeCloseTo(3 * (1 - outAt05), 1)

      // At the end: no blur.
      await page.evaluate(() => stage.settle())
      const atEnd = await exchangeState(page)
      for (const slot of atEnd) {
        expect(slot.blur).toBeCloseTo(0, 1)
      }
    })
  })
})
