// What a case of Badge cannot say: how the label is exchanged, how it pulses while it loads, and that its
// size and its colours hold together.

import type { Page } from "@playwright/test"

import { curveAt } from "../../svelte/src/behavior/curve"
import { springAt } from "../../svelte/src/behavior/spring"
import { curves, springs } from "../../svelte/src/tokens/values"
import { boxOf, colorOf, draw, set, settle, styleOf, wait } from "./controls/controls"
import { expect, test } from "./runner/kit-test"
import type { Stage } from "./runner/page"

declare const stage: Stage

/** What stands in the label: the new text, and the old one while it leaves. */
const texts = (page: Page) =>
  page.locator("[data-part=label] [data-cut-text]").evaluateAll((all) =>
    all.map((one) => {
      const { transform, filter, opacity } = getComputedStyle(one.parentElement!)
      return {
        text: one.textContent,
        y: transform === "none" ? 0 : new DOMMatrix(transform).m42,
        blur: Number(/blur\(([\d.]+)px\)/.exec(filter)?.[1] ?? 0),
        opacity: Number(opacity),
        isHeard: !one.closest("[aria-hidden=true]"),
      }
    }),
  )

const out = (share: number) => curveAt(curves.out, share)
const swap = (from: number, ms: number) =>
  springAt(springs.swap, { position: from, target: 0, speed: 0 }, ms).position

test.describe("a new label", () => {
  test("comes from 8 below on `swap`, and the old one leaves 8 upwards in 120 ms, both faded and with blur", async ({
    open,
  }) => {
    await open("Badge", { with: { label: "One" } }, async (page) => {
      await set(page, { label: "Two" })
      for (const [index, at] of [0, 30, 60, 90].entries()) {
        if (index > 0) await wait(page, 30)
        const [coming, leaving] = await texts(page)
        expect(coming).toMatchObject({ text: "Two", isHeard: true })
        expect(leaving).toMatchObject({ text: "One", isHeard: false })
        expect(coming!.y, `after ${at} ms`).toBeCloseTo(swap(8, at), 2)
        expect(coming!.blur).toBeCloseTo(swap(3, at), 2)
        expect(leaving!.y).toBeCloseTo(-8 * out(at / 120), 2)
        expect(leaving!.blur).toBeCloseTo(3 * out(at / 120), 2)
        expect(coming!.opacity).toBeCloseTo(1 - swap(1, at), 2)
        expect(leaving!.opacity).toBeCloseTo(1 - out(at / 120), 2)
      }
      await wait(page, 30)
      const [only, ...others] = await texts(page)
      expect(others).toEqual([])
      expect(only!.y).toBeCloseTo(swap(8, 120), 2)
      await wait(page, 180)
      expect((await texts(page))[0]!.y).toBeCloseTo(swap(8, 300), 2)
      await settle(page)
      expect(await texts(page)).toEqual([{ text: "Two", y: 0, blur: 0, opacity: 1, isHeard: true }])
    })
  })

  test("is never seen more than whole, where its spring goes further than its end", async ({ open }) => {
    await open("Badge", { with: { label: "One" } }, async (page) => {
      await set(page, { label: "Two" })
      const written: string[] = []
      let furthest = 0
      for (let at = 0; at < 600; at += 20) {
        await wait(page, 20)
        written.push(
          await page
            .locator("[data-part=label] .content")
            .first()
            .evaluate((it: HTMLElement) => it.style.opacity),
        )
        furthest = Math.max(furthest, 1 - swap(1, at + 20))
      }
      expect(furthest).toBeGreaterThan(1)
      expect(written.map(Number).filter((opacity) => opacity > 1 || opacity < 0)).toEqual([])
      expect(written.at(-1)).toBe("")
    })
  })

  test("gives all of the Badge its new width on `glide`, also when a Spinner goes with the old one", async ({
    open,
  }) => {
    for (const [from, to] of [
      [{ label: "Hi" }, { label: "Hello world" }],
      [{ label: "Hello world" }, { label: "Hi" }],
      [
        { label: "Connecting…", loading: true },
        { label: "Connected", loading: false },
      ],
    ])
      await open("Badge", { with: from! }, async (page) => {
        const before = (await boxOf(page, "badge")).width
        await set(page, to!)
        const seen: number[] = [(await boxOf(page, "badge")).width]
        for (let at = 0; at < 2; at++) {
          await wait(page, 60)
          seen.push((await boxOf(page, "badge")).width)
        }
        await settle(page)
        const after = (await boxOf(page, "badge")).width
        expect(Math.abs(after - before)).toBeGreaterThan(10)
        for (const [index, width] of seen.entries()) {
          const there = springAt(springs.glide, { position: before, target: after, speed: 0 }, index * 60)
          expect(width, `${to!.label} after ${index * 60} ms`).toBeCloseTo(there.position, 1)
        }
      })
  })

  test("and the old one stay in the place of the label while a Spinner or an icon comes or goes", async ({
    open,
  }) => {
    const not = { label: "Not connected", variant: "destructive", loading: false, icon: undefined }
    const loads = { label: "Connecting…", variant: "secondary", loading: true, icon: undefined }
    const done = { label: "Connected", variant: "success", loading: false, icon: undefined }
    const shows = { label: "On", variant: "success", loading: false, icon: "check" }
    for (const [from, to] of [
      [not, loads],
      [loads, not],
      [loads, done],
      [not, shows],
      [shows, not],
      [shows, loads],
    ] as const)
      await open("Badge", { with: from }, async (page) => {
        const { label: _label, ...others } = to
        await set(page, { label: to.label, ...others })
        let passed = 0
        for (let at = 0; at < 400; at += 15) {
          if (at > 0) await wait(page, 15)
          const seen = await page.locator("[data-part=badge]").evaluate((badge) => {
            const front = badge.querySelector("[data-part=spinner], [data-part=icon]")
            const place = badge.getBoundingClientRect()
            const start = front ? front.getBoundingClientRect().right + 6 : place.left + 8
            // What is seen of a text: what no box around it cuts off.
            const all = [...badge.querySelectorAll("[data-part=label] [data-cut-text]")].map((text) => {
              let { left, right } = text.getBoundingClientRect()
              for (let box = text.parentElement!; box !== badge; box = box.parentElement!) {
                if (getComputedStyle(box).overflowX === "visible") continue
                const around = box.getBoundingClientRect()
                ;[left, right] = [Math.max(left, around.left), Math.min(right, around.right)]
              }
              return { text: text.textContent, out: [start - left, right - (place.right - 8)] }
            })
            return all.map(({ text, out }) => ({ text, out: Math.max(...out) }))
          })
          passed += seen.length - 1
          for (const { text, out } of seen)
            expect(out, `${from.label} to ${to.label}, ${text} after ${at} ms`).toBeLessThan(0.1)
        }
        expect(passed).toBeGreaterThan(5)
      })
  })

  test("wins over the one before it, and nothing piles up", async ({ open }) => {
    await open("Badge", { with: { label: "First" } }, async (page) => {
      await set(page, { label: "Second" })
      await wait(page, 32)
      const [second] = await texts(page)
      await set(page, { label: "Third" })
      const [third, leaving, ...others] = await texts(page)
      expect(others).toEqual([])
      expect(third!.text).toBe("Third")
      // It turns round from where it is.
      expect(leaving!.text).toBe("Second")
      expect(leaving!.y).toBeCloseTo(second!.y, 1)
      expect(second!.opacity).toBeLessThan(0.9)
      expect(leaving!.opacity).toBeCloseTo(second!.opacity, 2)
      expect(third!.opacity).toBe(0)
      await settle(page)
      expect(await texts(page)).toEqual([{ text: "Third", y: 0, blur: 0, opacity: 1, isHeard: true }])
    })
  })

  test("is in its place at once under reduced motion, and only fades", async ({ open }) => {
    await open("Badge", { with: { label: "One" }, motion: "reduced" }, async (page) => {
      await set(page, { label: "Another one" })
      const { width } = await boxOf(page, "badge")
      for (const [index, at] of [0, 60].entries()) {
        if (index > 0) await wait(page, 60)
        const [coming, leaving] = await texts(page)
        expect(coming).toMatchObject({ text: "Another one", y: 0, blur: 0, isHeard: true })
        expect(leaving).toMatchObject({ text: "One", y: -8, blur: 3, isHeard: false })
        expect(coming!.opacity).toBeCloseTo(1 - swap(1, at), 2)
        expect(leaving!.opacity).toBeCloseTo(1 - out(at / 120), 2)
      }
      await settle(page)
      expect(await texts(page)).toEqual([{ text: "Another one", y: 0, blur: 0, opacity: 1, isHeard: true }])
      expect((await boxOf(page, "badge")).width).toBe(width)
    })
  })
})

test("a new mode gives both labels their new colours at once, also while one leaves", async ({ open }) => {
  await open(
    "Badge",
    { with: { label: "One", variant: "success" }, theme: { mode: "system" } },
    async (page) => {
      const colors = () =>
        page
          .locator("[data-part=label] [data-cut-text]")
          .evaluateAll((all) => all.map((one) => getComputedStyle(one).color))
      const light = await colorOf(page, "success-text")
      await set(page, { label: "Two" })
      await wait(page, 40)
      expect(await colors()).toEqual([light, light])
      await page.emulateMedia({ colorScheme: "dark" })
      await draw(page)
      const dark = await colorOf(page, "success-text")
      expect(dark).not.toBe(light)
      expect(await colors()).toEqual([dark, dark])
    },
  )
})

test("a new variant changes the colours in 300 ms and moves nothing, as does the same label", async ({
  open,
}) => {
  await open("Badge", { with: { label: "Status", variant: "success", icon: "check" } }, async (page) => {
    const colors = async () => [
      ...(await styleOf(page, "badge", "background-color")),
      ...(await styleOf(page, "label", "color")),
      ...(await styleOf(page, "icon", "color")),
    ]
    const of = async (family: string) => [
      await colorOf(page, `${family}-tint`),
      await colorOf(page, `${family}-text`),
      await colorOf(page, `${family}-text`),
    ]
    const [from, to] = [await of("success"), await of("destructive")]
    await set(page, { label: "Status", variant: "destructive" })
    expect(await colors()).toEqual(from)
    expect(await texts(page)).toEqual([{ text: "Status", y: 0, blur: 0, opacity: 1, isHeard: true }])
    await wait(page, 150)
    for (const [index, color] of (await colors()).entries())
      expect([from[index], to[index]]).not.toContain(color)
    await wait(page, 150)
    expect(await colors()).toEqual(to)
  })
})

test("the icon and the Spinner have the colour of the label in every variant", async ({ open }) => {
  for (const variant of ["primary", "secondary", "outline", "success", "warning", "destructive"])
    for (const [part, given] of [
      ["icon", { icon: "check" }],
      ["spinner", { loading: true }],
    ] as const)
      await open("Badge", { with: { label: "Status", variant, ...given } }, async (page) => {
        expect(await styleOf(page, part, "color"), variant).toEqual(await styleOf(page, "label", "color"))
      })
})

test("a Badge is 24 high, 32 at a text size of 200%, and its label stands in the middle", async ({
  open,
}) => {
  for (const [textScale, height] of [
    [1, 24],
    [2, 32],
  ] as const)
    for (const given of [{}, { icon: "check" }, { loading: true }])
      await open("Badge", { with: { label: "Connected", ...given }, textScale }, async (page) => {
        const [badge, label] = [await boxOf(page, "badge"), await boxOf(page, "label")]
        expect(badge.height).toBe(height)
        expect(label.top + label.height / 2).toBeCloseTo(badge.top + height / 2, 2)
        expect(label.height).toBe(16 * textScale)
        // The text itself stands in the middle of that box too.
        const line = await page.locator("[data-part=label] [data-cut-text]").boundingBox()
        expect(line!.y + line!.height / 2).toBeCloseTo(badge.top + height / 2, 2)
      })
})

test.describe("a Badge that loads", () => {
  const opacity = async (page: Page) => Number((await styleOf(page, "badge", "opacity"))[0])

  test("pulses from 1 to 0.6 and back, with a Spinner of 12 in place of the icon", async ({ open }) => {
    await open("Badge", { with: { label: "Busy", loading: true, icon: "check" } }, async (page) => {
      expect(await boxOf(page, "spinner")).toMatchObject({ width: 12, height: 12 })
      expect(await page.locator("[data-part=icon]").count()).toBe(0)
      expect(await opacity(page)).toBeCloseTo(1, 2)
      await wait(page, 400)
      expect(Math.abs((await opacity(page)) - 0.76)).toBeLessThan(0.01)
      await wait(page, 400)
      expect(await opacity(page)).toBeCloseTo(0.6, 2)
    })
  })

  test("keeps its opacity under reduced motion", async ({ open }) => {
    await open("Badge", { with: { label: "Busy", loading: true }, motion: "reduced" }, async (page) => {
      for (const ms of [0, 400, 400]) {
        if (ms > 0) await wait(page, ms)
        expect(await opacity(page)).toBe(1)
      }
    })
  })
})

test('a label that goes from "111 left" to "888 left" keeps its width', async ({ open }) => {
  await open("Badge", { with: { label: "111 left" } }, async (page) => {
    const { width } = await boxOf(page, "badge")
    await set(page, { label: "888 left" })
    await wait(page, 48)
    expect((await boxOf(page, "badge")).width).toBeCloseTo(width, 2)
    await settle(page)
    expect((await boxOf(page, "badge")).width).toBeCloseTo(width, 2)
  })
})

test("a new label is announced once with `live`, and never without it", async ({ open }) => {
  for (const live of [true, false])
    await open("Badge", { with: { label: "One", live } }, async (page) => {
      await set(page, { label: "Two" })
      await settle(page)
      await draw(page)
      expect(await page.evaluate(() => stage.outcome().said)).toEqual(live ? ["Two"] : [])
    })
})

test("a label that is longer than its room ends with an ellipsis", async ({ open }) => {
  const label = "Only in the project harbour-api, and only until the end of this session"
  await open("Badge", { with: { label }, window: { width: 320, height: 200 } }, async (page) => {
    expect(await boxOf(page, "badge")).toMatchObject({ width: 288, height: 24 })
    const text = page.locator("[data-part=label] [data-cut-text]")
    expect(await text.evaluate((one) => one.scrollWidth > one.clientWidth)).toBe(true)
    expect(await text.evaluate((one) => getComputedStyle(one).textOverflow)).toBe("ellipsis")
  })
})
