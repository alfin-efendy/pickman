// Who has the focus in a group and in the panel of Tabs, and who gets it when the element that had it moves,
// goes or is disabled. The kit gives back only what its own change has taken.

import type { Page } from "@playwright/test"

import { boxOf, events, expect, middleOf, set, settle, statesOf, test } from "./controls/controls"
import type { Stage } from "./runner/page"

declare const stage: Stage

const KINDS = [
  { kind: "toggle-group", part: "item" },
  { kind: "multiple", part: "item" },
  { kind: "tabs", part: "tab" },
  { kind: "line", part: "tab" },
  { kind: "radio-group", part: "ring" },
] as const

const list = (order: string, off = "") =>
  [...order].map((value) => ({ value, label: `Number ${value}`, disabled: off.includes(value) }))

const focusedPart = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-part") ?? null)

/** The part that a key goes to. */
const goBy = async (page: Page, key = "Tab") => {
  await page.keyboard.press(key)
  await settle(page)
  return await focusedPart(page)
}

/** Another state of the page, after which the application moves the focus itself before anybody else can. */
const setAndLeave = (page: Page, options: Record<string, unknown>) =>
  page.evaluate(async (options) => {
    const done = stage.set(options)
    document.querySelector<HTMLElement>("[data-part=after]")!.focus()
    await done
  }, options)

for (const { kind, part } of KINDS)
  test.describe(`the focus in a group, ${kind}`, () => {
    /** The focus on an entry, from a key. */
    async function goTo(page: Page, value: string) {
      await page.keyboard.press("Tab")
      await page.keyboard.press("Tab")
      for (let left = 6; left > 0 && (await focusedPart(page)) !== `${part}/${value}`; left--)
        await page.keyboard.press("ArrowRight")
      await settle(page)
      expect(await focusedPart(page)).toBe(`${part}/${value}`)
    }
    const chosen = (value: string) => (kind === "multiple" ? [value] : value)

    test("is not taken from where the application has put it while the entries were sorted", async ({
      open,
      browserName,
    }) => {
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "a")
        await page.evaluate((part) => {
          const after = document.querySelector<HTMLElement>("[data-part=after]")!
          document.querySelector(`[data-part="${part}/a"]`)!.addEventListener("blur", () => after.focus())
        }, part)
        await set(page, { items: list("bcdefa") })
        await settle(page)
        // Only Chromium tells an element that it has lost the focus because it was moved.
        expect(await focusedPart(page)).toBe(browserName === "chromium" ? "after" : `${part}/a`)
      })
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "a")
        await setAndLeave(page, { items: list("bcdefa") })
        await settle(page)
        expect(await focusedPart(page)).toBe("after")
      })
    })

    test("goes to the one in the order of Tab when its entry goes or is disabled", async ({ open }) => {
      for (const [how, items] of [
        ["gone", list("acdef")],
        ["disabled", list("abcdef", "b")],
      ] as const)
        for (const by of ["a key", "a press"])
          await open("a-group", { with: { kind } }, async (page) => {
            const { left, top, height } = await boxOf(page, `${part}/b`)
            if (by === "a key") await goTo(page, "b")
            else await page.mouse.click(left + 4, top + height / 2)
            await settle(page)
            const before = await events(page)
            await set(page, { items, value: chosen("c") })
            await settle(page)
            expect(await focusedPart(page), `${how}, ${by}`).toBe(`${part}/c`)
            // With its line only if that was there before.
            const isLined = (await statesOf(page, `${part}/c`)).includes("focus")
            expect(isLined, `${how}, ${by}`).toBe(by === "a key")
            expect(await events(page)).toEqual(before)
            expect(await goBy(page, "ArrowRight")).toBe(`${part}/d`)
          })
    })

    test("goes to the first enabled entry when the chosen one is disabled under it", async ({ open }) => {
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "a")
        await set(page, { items: list("abcdef", "a") })
        await settle(page)
        expect(await focusedPart(page)).toBe(`${part}/b`)
        expect(await events(page)).toEqual([])
      })
    })

    test("stays with nobody when the application has given it away", async ({ open }) => {
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "b")
        await page.evaluate(() => (document.activeElement as HTMLElement).blur())
        await settle(page)
        await set(page, { items: list("acdefb") })
        await set(page, { items: list("acdef") })
        await settle(page)
        expect(await focusedPart(page)).toBe(null)
      })
    })

    test("does not recover a focus given up when the last entry went away", async ({ open }) => {
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "a")
        await set(page, { items: [], value: null })
        await settle(page)
        expect(await focusedPart(page)).toBe(null)
        await set(page, { items: list("abc"), value: chosen("c") })
        await settle(page)
        expect(await focusedPart(page)).toBe(null)
        expect(await events(page)).toEqual([])
        if (kind !== "multiple") {
          await page.locator("[data-part=reset]").focus()
          expect(await goBy(page)).toBe(`${part}/c`)
        }
      })
    })

    test("leaves with Tab from the entry that has it, also after another choice", async ({ open }) => {
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "a")
        await set(page, { value: chosen("f") })
        await settle(page)
        expect(await focusedPart(page)).toBe(`${part}/a`)
        expect(await goBy(page, "Tab")).toBe(part === "tab" ? "panel/f" : "after")
        // It comes back to the chosen one, or where several can be chosen to the one that had it last.
        expect(await goBy(page, "Shift+Tab")).toBe(`${part}/${kind === "multiple" ? "a" : "f"}`)
      })
      await open("a-group", { with: { kind } }, async (page) => {
        await goTo(page, "b")
        await set(page, { value: chosen("a") })
        await settle(page)
        expect(await goBy(page, "Shift+Tab")).toBe("reset")
      })
    })
  })

test.describe("the focus in the panel of Tabs", () => {
  test("goes past what cannot have it, to the panel itself", async ({ open }) => {
    for (const one of ["text", "disabled", "inert", "hidden"])
      await open("panels", { with: { one } }, async (page) => {
        await page.keyboard.press("Tab")
        for (const part of ["tab/one", "panel/one", "after"]) expect(await goBy(page, "Tab"), one).toBe(part)
      })
  })

  test("goes to the first button when a dialog around the panel opens", async ({ open }) => {
    await open("panels", { with: { modal: true } }, async (page) => {
      await page.locator("dialog").evaluate((dialog) => (dialog as HTMLDialogElement).showModal())
      await settle(page)
      expect(await focusedPart(page)).toBe("reset")
      expect(await goBy(page, "Tab")).toBe("tab/one")
      expect(await goBy(page, "Tab")).toBe("one/first")
    })
  })

  /** On the first button in the panel, from a key. */
  async function goInside(page: Page) {
    for (let presses = 0; presses < 3; presses++) await page.keyboard.press("Tab")
    await settle(page)
    expect(await focusedPart(page)).toBe("one/first")
  }

  test("goes to the panel when what had it can have it no more", async ({ open }) => {
    for (const one of ["text", "disabled", "inert", "hidden"])
      await open("panels", {}, async (page) => {
        await goInside(page)
        await set(page, { one })
        await settle(page)
        expect(await focusedPart(page), one).toBe("panel/one")
        expect(await statesOf(page, "panel/one")).toEqual(["focus"])
        expect(await goBy(page, "Tab"), one).toBe("after")
      })
  })

  test("goes to the first that can have it when the application shows another panel", async ({ open }) => {
    for (const [two, part] of [
      ["button", "two/first"],
      ["two", "two/first"],
      ["text", "panel/two"],
      ["inert", "panel/two"],
    ] as const)
      await open("panels", { with: { two } }, async (page) => {
        await goInside(page)
        await set(page, { value: "two" })
        await settle(page)
        expect(await focusedPart(page), two).toBe(part)
        expect(await page.evaluate(() => document.activeElement!.matches(":focus-visible"))).toBe(true)
        expect(await events(page)).toEqual([])
      })
  })

  test("shows no line on the panel that gets it after a press", async ({ open }) => {
    await open("panels", { with: { two: "text" } }, async (page) => {
      const { x, y } = await middleOf(page, "one/first")
      await page.mouse.click(x, y)
      await page.evaluate(() => document.querySelector<HTMLElement>("[data-part='one/first']")!.focus())
      await set(page, { value: "two" })
      await settle(page)
      expect(await focusedPart(page)).toBe("panel/two")
      expect(await statesOf(page, "panel/two")).toEqual([])
    })
  })

  test("is taken neither from outside nor from a tab", async ({ open }) => {
    await open("panels", {}, async (page) => {
      await goInside(page)
      await setAndLeave(page, { value: "two" })
      await settle(page)
      expect(await focusedPart(page)).toBe("after")
      await page.evaluate(() => document.querySelector<HTMLElement>("[data-part='tab/two']")!.focus())
      await set(page, { value: "one" })
      await settle(page)
      expect(await focusedPart(page)).toBe("tab/two")
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await set(page, { value: "two", two: "text" })
      await settle(page)
      expect(await focusedPart(page)).toBe(null)
    })
  })
})
