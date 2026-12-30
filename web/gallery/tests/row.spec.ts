// What a row that scrolls has in view: which entry it brings there and when, and that it leaves alone what the
// user has scrolled by hand.

import type { Page } from "@playwright/test"

import { boxOf, draw, expect, set, settle, test } from "./controls/controls"
import type { InRealTime } from "./controls/in-real-time"
import { lineAround, wholeLine } from "./controls/pixels"
import { test as onServer } from "./gallery-server"
import type { Stage } from "./runner/page"

declare const stage: Stage

const ROWS = [
  { kind: "toggle-group", part: "item" },
  { kind: "tabs", part: "tab" },
  { kind: "line", part: "tab" },
] as const

const list = (order = "abcdef", label = (value: string) => `Number ${value}`) =>
  [...order].map((value) => ({ value, label: label(value) }))

const scrolled = (page: Page) =>
  page.evaluate(() => {
    const area = document
      .querySelector("[data-part=list]")!
      .querySelector("[tabindex='-1']:not([data-entry])")!
    return Math.round(area.scrollLeft)
  })

/** Scrolls the row by hand, and lets it hear of that. */
async function scrollTo(page: Page, left: number) {
  await page.evaluate((left) => {
    const area = document
      .querySelector("[data-part=list]")!
      .querySelector("[tabindex='-1']:not([data-entry])")!
    area.scrollLeft = left
  }, left)
  await settle(page)
  expect(await scrolled(page)).toBe(left)
}

/** How far an entry stands out of the room of its row. Not every browser scrolls by less than 1 px. */
async function outOf(page: Page, part: string) {
  // With the frames of the browser, in which it scrolls to the focus by itself.
  await draw(page)
  await settle(page)
  const [room, entry] = [await boxOf(page, "list"), await boxOf(page, part)]
  return Math.max(0, room.left - entry.left, entry.right - room.right)
}

for (const { kind, part } of ROWS)
  test.describe(`a row in a narrow room, ${kind}`, () => {
    const narrow = { kind, width: 180 }

    test("stays where the user has scrolled it, whatever else is drawn", async ({ open }) => {
      await open("a-group", { with: { ...narrow, items: list() } }, async (page) => {
        await scrollTo(page, 180)
        await set(page, {
          items: list("abcdef", (value) => `Number ${value}${value === "f" ? " updated" : ""}`),
        })
        await settle(page)
        expect(await scrolled(page), "a new label").toBe(180)
        await set(page, { items: list() })
        await settle(page)
        expect(await scrolled(page), "a new list with the same values").toBe(180)
        await set(page, { own: { class: "mine" } })
        await settle(page)
        expect(await scrolled(page), "another option").toBe(180)
        await set(page, { width: 170 })
        await settle(page)
        expect(await scrolled(page), "another size").toBe(180)
      })
      await open("a-group", { with: narrow }, async (page) => {
        await page.keyboard.press("Tab")
        await page.keyboard.press("Tab")
        await draw(page)
        await settle(page)
        await scrollTo(page, 180)
        // The user goes to another window and comes back: the entry has kept the focus here.
        await page.evaluate(() => {
          for (const name of ["blur", "focus"]) document.activeElement!.dispatchEvent(new FocusEvent(name))
        })
        await draw(page)
        expect(await scrolled(page), "the same focus").toBe(180)
      })
    })

    test("a scroll by hand wins even in the frame of a new focus", async ({ open }) => {
      for (const how of ["scroll", "wheel", "touchmove", "pointerdown"] as const)
        await open("a-group", { with: narrow }, async (page) => {
          const left = how === "scroll" || how === "wheel" ? 180 : 3
          const immediate = await page.evaluate(
            ({ how, left }) => {
              const entry = document.querySelector<HTMLElement>("[data-entry]")!
              const area = entry.parentElement!
              entry.focus()
              // The one of a pointer has a place, as in every browser.
              const { left: clientX, top: clientY } = entry.getBoundingClientRect()
              if (how === "pointerdown")
                entry.dispatchEvent(new PointerEvent(how, { bubbles: true, clientX, clientY }))
              else if (how !== "scroll") entry.dispatchEvent(new Event(how, { bubbles: true }))
              area.scrollLeft = left
              area.dispatchEvent(new Event("scroll"))
              return area.scrollLeft
            },
            { how, left },
          )
          expect(immediate, how).toBe(left)
          // Let the browser draw its focus before the case clock settles the row.
          await draw(page)
          await settle(page)
          expect(await scrolled(page), how).toBe(left)
          await set(page, { width: 160 })
          await settle(page)
          expect(await scrolled(page), `${how}, then a resize`).toBe(left)
        })
    })

    test("keeps in view what was there when the room or a label gets another size", async ({ open }) => {
      await open("a-group", { with: narrow }, async (page) => {
        await page.keyboard.press("Tab")
        await page.keyboard.press("Tab")
        await page.keyboard.press("End")
        expect(await outOf(page, `${part}/f`)).toBeLessThanOrEqual(1)
        await set(page, { width: 120 })
        expect(await outOf(page, `${part}/f`), "a smaller room").toBeLessThanOrEqual(1)
        await set(page, { width: 180, items: list("abcdef", (value) => `The number ${value}`) })
        expect(await outOf(page, `${part}/f`), "longer labels").toBeLessThanOrEqual(1)
      })
    })

    test("shows what came last of a choice and a focus in the same moment", async ({ open }) => {
      for (const motion of ["reduced", undefined] as const)
        await open("a-group", { with: narrow, ...(motion && { motion }) }, async (page) => {
          await page.evaluate((part) => {
            const first = document.querySelector(`[data-part="${part}/a"]`)!
            first.addEventListener("focus", () => void stage.set({ value: "f" }), { once: true })
          }, part)
          await page.keyboard.press("Tab")
          await page.keyboard.press("Tab")
          expect(await outOf(page, `${part}/f`), "a choice on the focus").toBeLessThanOrEqual(1)
          expect(await page.evaluate(() => document.activeElement?.getAttribute("data-part"))).toBe(
            `${part}/a`,
          )
        })
      for (const [how, last, value] of [
        ["the focus and then a choice", "f", "f"],
        ["a choice and then the focus", "a", "e"],
      ] as const)
        await open("a-group", { with: { ...narrow, value: "c" } }, async (page) => {
          await page.evaluate(
            async ([part, last, value]) => {
              const first = document.querySelector<HTMLElement>(`[data-part="${part}/a"]`)!
              if (last === "f") first.focus()
              const done = stage.set({ value })
              if (last === "a") first.focus()
              await done
            },
            [part, last, value] as const,
          )
          expect(await outOf(page, `${part}/${last}`), how).toBeLessThanOrEqual(1)
        })
    })

    test("comes back to the entry with the focus on a key, and to a new choice", async ({ open }) => {
      await open("a-group", { with: narrow }, async (page) => {
        await page.keyboard.press("Tab")
        await page.keyboard.press("Tab")
        await settle(page)
        for (const key of ["Home", "Space"]) {
          await scrollTo(page, 180)
          await page.keyboard.press(key)
          expect(await outOf(page, `${part}/a`), key).toBeLessThanOrEqual(1)
        }
        await scrollTo(page, 180)
        await set(page, { value: "b" })
        expect(await outOf(page, `${part}/b`), "a new choice").toBeLessThanOrEqual(1)
      })
    })

    test("cuts an entry that is longer than the room, and shows all of its focus line", async ({ open }) => {
      const long = list("abcdef", (value) => `Very very very very very long label ${value}`)
      const mixed = list("abcdef", (value) => (value === "c" ? "Very very very very very long label" : value))
      for (const stretch of [false, true])
        for (const items of [long, mixed])
          await open("a-group", { with: { ...narrow, items, own: { stretch } } }, async (page) => {
            const room =
              (await boxOf(page, "list")).width - (kind === "toggle-group" ? 4 : kind === "tabs" ? 8 : 0)
            const widths = await Promise.all(
              items.map(async ({ value }) => (await boxOf(page, `${part}/${value}`)).width),
            )
            const what = `${stretch ? "stretch" : "as wide as they are"}, ${items === long ? "all" : "one"} long`
            // The longest one takes all of the room, and with `stretch` the others do so too.
            expect(widths[2], what).toBeCloseTo(room, 1)
            if (stretch) for (const width of widths) expect(width, what).toBeCloseTo(room, 1)
            await page.keyboard.press("Tab")
            await page.keyboard.press("Tab")
            for (const value of "abcdef") {
              expect(await outOf(page, `${part}/${value}`), `${what}, ${value}`).toBeLessThanOrEqual(1)
              expect(
                await lineAround(page, await boxOf(page, `${part}/${value}`)),
                `${what}, ${value}`,
              ).toEqual(wholeLine)
              await page.keyboard.press("ArrowRight")
            }
          })
    })

    test("is not wider than its entries need where they are stretched and have room", async ({ open }) => {
      await open("a-group", { with: { kind, width: 400, own: { stretch: true } } }, async (page) => {
        const widths = await Promise.all(
          [..."abcdef"].map(async (value) => (await boxOf(page, `${part}/${value}`)).width),
        )
        for (const width of widths) expect(width).toBeCloseTo(widths[0]!, 1)
        expect(widths[0]).toBeLessThan(110)
      })
    })
  })

onServer(
  "the choice that an application makes on a focus is in view, in the time of the browser",
  async ({ page, gallery }) => {
    await page.route("**/trial", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
    )
    await page.goto(`${gallery}/trial`)
    await page.evaluate((path) => import(path), "/tests/controls/in-real-time.ts")
    for (const { kind, part } of ROWS)
      for (const motion of ["reduce", "no-preference"] as const) {
        await page.emulateMedia({ reducedMotion: motion })
        await page.evaluate(
          ([kind, part]) => {
            document.body.replaceChildren()
            const set = (window as never as InRealTime).show({ kind, width: 180 })
            const first = document.querySelector(`[data-part="${part}/a"]`)!
            first.addEventListener("focus", () => set({ value: "f" }), { once: true })
            document.querySelector<HTMLElement>("[data-part=reset]")!.focus()
          },
          [kind, part] as const,
        )
        await page.keyboard.press("Tab")
        const out = await page.evaluate(async (part) => {
          for (let frame = 0; frame < 6; frame++) await new Promise((next) => requestAnimationFrame(next))
          const box = (one: string) => document.querySelector(`[data-part="${one}"]`)!.getBoundingClientRect()
          const [room, entry] = [box("list"), box(`${part}/f`)]
          return Math.max(0, room.left - entry.left, entry.right - room.right)
        }, part)
        expect(out, `${kind}, ${motion}`).toBeLessThanOrEqual(1)
      }
  },
)
