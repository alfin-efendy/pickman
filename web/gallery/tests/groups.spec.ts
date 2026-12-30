// What a case cannot say of a Toggle Group and of Tabs, which share the pill, the row that scrolls and the
// keys: how the pill glides, what stays in view, and what an application is told that does something wrong.

import type { Page } from "@playwright/test"

import { curveAt } from "../../svelte/src/behavior/curve"
import { springAt } from "../../svelte/src/behavior/spring"
import { curves, springs } from "../../svelte/src/tokens/values"
import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  middleOf,
  mouseTo,
  optionsNow,
  set,
  settle,
  statesOf,
  styleOf,
  test,
  wait,
} from "./controls/controls"
import { isLike, lineAround, pixelsOf, rgbOf, wholeLine as whole } from "./controls/pixels"
import { test as onServer } from "./gallery-server"
import type { Stage } from "./runner/page"

declare const stage: Stage

const items = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
]
const theme = { label: "Theme", items, value: "system" }

const GROUPS = [
  { name: "ToggleGroup", part: "item" },
  { name: "Tabs", part: "tab" },
] as const

const focusedPart = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-part") ?? null)

/** Every pill on the page. */
const pills = (page: Page) =>
  page.locator("[data-part^=pill]").evaluateAll((all) =>
    all.map((pill) => {
      const { left, width } = pill.getBoundingClientRect()
      return { left, width, opacity: Number(getComputedStyle(pill).opacity) }
    }),
  )

/** What of an entry one sees in the colour of the pill, from its left edge to its right one. */
const inPill = (page: Page, entry: string) =>
  page
    .locator(`[data-part="${entry}"] [data-part^=chosenText]`)
    .evaluateAll((all) =>
      all.map((copy) => ({ clip: getComputedStyle(copy).clipPath, color: getComputedStyle(copy).color })),
    )

for (const { name, part } of GROUPS)
  test.describe(`the pill of ${name}`, () => {
    /** Where the pill is `ms` after it has left the first entry for the last one. */
    async function expected(page: Page, ms: number) {
      const [from, to] = [await boxOf(page, `${part}/system`), await boxOf(page, `${part}/dark`)]
      const on = (position: number, target: number) =>
        springAt(springs.pill, { position, target, speed: 0 }, ms).position
      return { left: on(from.left, to.left), width: on(from.width, to.width) }
    }

    test("glides from the first entry to the third on `pill`", async ({ open }) => {
      await open(name, { with: theme }, async (page) => {
        await set(page, { value: "dark" })
        for (const [at, step] of [
          [0, 0],
          [100, 100],
          [600, 500],
        ] as const) {
          if (step > 0) await wait(page, step)
          const [pill, ...others] = await pills(page)
          expect(others).toEqual([])
          const there = await expected(page, at)
          expect(pill!.left, `after ${at} ms`).toBeCloseTo(there.left, 1)
          expect(pill!.width, `after ${at} ms`).toBeCloseTo(there.width, 1)
          expect(pill!.opacity).toBe(1)
        }
      })
    })

    test("changes the colour of the text exactly at its edge while it passes", async ({ open }) => {
      await open(name, { with: theme }, async (page) => {
        await set(page, { value: "dark" })
        const [fill, on, ground] = [
          await rgbOf(page, "primary-fill"),
          await rgbOf(page, "primary-on"),
          await rgbOf(page, "card"),
        ]
        const [text, muted] = [await colorOf(page, "primary-on"), await rgbOf(page, "muted-foreground")]
        let passed = 0
        for (let at = 0; at <= 300; at += 20) {
          const pill = (await pills(page))[0]!
          for (const { value } of items) {
            const entry = await boxOf(page, `${part}/${value}`)
            // Inside the round ends and the line of the pill, and in the height of the text.
            const [left, right] = [
              Math.max(entry.left, pill.left + 8),
              Math.min(entry.right, pill.left + pill.width - 8),
            ]
            const text = { top: entry.top + 8, height: entry.height - 16 }
            const isLight = ([r]: number[]) => r! > 200
            if (right - left > 2) {
              const seen = await pixelsOf(page, { left, width: right - left, ...text })
              // Between the fill and the colour on it, and never the one of an entry that is not chosen:
              // that one is lighter than the fill and darker than what stands on it.
              if (seen.some(({ color }) => isLike(color, on, 40))) passed++
              expect(seen.some(({ color }) => isLike(color, fill))).toBe(true)
            }
            const outside = [
              { left: entry.left, width: Math.min(entry.right, pill.left - 1) - entry.left },
              { left: Math.max(entry.left, pill.left + pill.width + 1), width: 0 },
            ]
            outside[1]!.width = entry.right - outside[1]!.left
            for (const one of outside.filter(({ width }) => width > 2)) {
              const seen = await pixelsOf(page, { ...one, ...text })
              expect(
                seen.filter(({ color }) => color.some((channel, index) => channel < muted[index]! - 8)),
                `what is darker than a text that is not chosen, outside the pill after ${at} ms`,
              ).toEqual([])
              expect(seen.some(({ color }) => isLight(color) && isLike(color, ground, 8))).toBe(true)
            }
          }
          await wait(page, 20)
        }
        // The text of all three has been seen in the pill.
        expect(passed).toBeGreaterThan(8)
        await settle(page)
        const [copy] = await inPill(page, `${part}/dark`)
        expect(copy).toEqual({ clip: "none", color: text })
        expect(await inPill(page, `${part}/system`)).toEqual([])
      })
    })

    test("shows the text of an entry that it passes in both colours at once", async ({ open }) => {
      await open(name, { with: theme }, async (page) => {
        await set(page, { value: "dark" })
        await wait(page, 100)
        const pill = (await pills(page))[0]!
        const light = await boxOf(page, `${part}/light`)
        const [copy] = await inPill(page, `${part}/light`)
        const [, right, , left] = copy!.clip.match(/-?[\d.]+(?=px)/g)!.map(Number)
        expect(light.left + left!).toBeCloseTo(pill.left, 1)
        expect(light.right - right!).toBeCloseTo(pill.left + pill.width, 1)
        // Its own text below has the colour of an entry that is not chosen.
        expect(await styleOf(page, `${part}/light`, "color")).toEqual([
          await colorOf(page, "muted-foreground"),
        ])
      })
    })

    test("goes on from where it is when the choice changes again on its way", async ({ open }) => {
      await open(name, { with: theme }, async (page) => {
        await set(page, { value: "dark" })
        await wait(page, 96)
        const [before] = await pills(page)
        await set(page, { value: "system" })
        const [after] = await pills(page)
        expect(after!.left).toBeCloseTo(before!.left, 1)
        // It takes its speed along, so it goes on for a moment before it comes back.
        await wait(page, 16)
        expect((await pills(page))[0]!.left).toBeGreaterThan(before!.left)
        await settle(page)
        expect((await pills(page))[0]!.left).toBeCloseTo((await boxOf(page, `${part}/system`)).left, 1)
      })
    })

    test("stands at the new entry in the next frame under reduced motion", async ({ open }) => {
      await open(name, { with: theme, motion: "reduced" }, async (page) => {
        await set(page, { value: "dark" })
        const { left, width } = await boxOf(page, `${part}/dark`)
        expect(await pills(page)).toEqual([{ left, width, opacity: 1 }])
        expect(await inPill(page, `${part}/system`)).toEqual([])
      })
    })

    test("stays with its entry and does not glide when the window changes", async ({ open }) => {
      const wide = { ...theme, value: "dark", stretch: true }
      await open(name, { with: wide, window: { width: 700, height: 400 } }, async (page) => {
        const before = await boxOf(page, `${part}/dark`)
        await page.setViewportSize({ width: 500, height: 400 })
        await draw(page)
        const after = await boxOf(page, `${part}/dark`)
        expect(after.left).toBeLessThan(before.left - 50)
        expect(await pills(page)).toEqual([{ left: after.left, width: after.width, opacity: 1 }])
      })
    })

    test("passes over a disabled entry, whose text stays dimmed in the pill", async ({ open }) => {
      const without = items.map((item) => ({ ...item, disabled: item.value === "light" }))
      await open(name, { with: { ...theme, items: without } }, async (page) => {
        expect(await styleOf(page, `${part}/light`, "opacity")).toEqual(["0.5"])
        await page.keyboard.press("Tab")
        await page.keyboard.press("ArrowRight")
        await draw(page)
        expect(await focusedPart(page)).toBe(`${part}/dark`)
        await wait(page, 90)
        const copy = page.locator(`[data-part="${part}/light"] [data-part^=chosenText]`)
        // Neither the entry nor the text is dimmed twice, and the pill does not hide the text.
        const seen = await copy.evaluate((one) => {
          const box = one.getBoundingClientRect()
          const [top] = document.elementsFromPoint(0, 0)
          return { width: box.width, opacity: getComputedStyle(one).opacity, top: top?.localName }
        })
        expect(seen.opacity).toBe("0.5")
        expect(await styleOf(page, `${part}/light`, "opacity")).toEqual(["1"])
        await settle(page)
        expect(await styleOf(page, `${part}/light`, "opacity")).toEqual(["0.5"])
      })
    })
  })

test("the first pill fades in at its item in 160 ms, and does not glide", async ({ open }) => {
  await open("ToggleGroup", { with: { ...theme, value: null } }, async (page) => {
    expect(await pills(page)).toEqual([])
    const { x, y } = await middleOf(page, "item/dark")
    await page.mouse.click(x, y)
    await draw(page)
    const { left, width } = await boxOf(page, "item/dark")
    expect(await pills(page)).toEqual([{ left, width, opacity: 0 }])
    await wait(page, 80)
    const [half] = await pills(page)
    expect(half).toMatchObject({ left, width })
    expect(half!.opacity).toBeCloseTo(curveAt(curves.out, 0.5), 2)
    await wait(page, 80)
    expect(await pills(page)).toEqual([{ left, width, opacity: 1 }])
  })
})

test.describe("a Toggle Group with several choices", () => {
  const several = { label: "Format", items, multiple: true, value: ["dark"] }

  test("has a pill for each, which fades in and out, and lists them in the order of the items", async ({
    open,
  }) => {
    await open("ToggleGroup", { with: several }, async (page) => {
      const [system, dark] = [await boxOf(page, "item/system"), await boxOf(page, "item/dark")]
      await page.mouse.click(system.left + 10, (system.top + system.bottom) / 2)
      await draw(page)
      const places = [system, dark].map(({ left, width }) => ({ left, width }))
      expect(await pills(page)).toEqual([
        { ...places[0], opacity: 0 },
        { ...places[1], opacity: 1 },
      ])
      await wait(page, 80)
      const share = curveAt(curves.out, 0.5)
      expect((await pills(page))[0]!.opacity).toBeCloseTo(share, 2)
      expect(await page.locator("[data-part^=chosenText]").count()).toBe(2)
      await settle(page)
      await page.mouse.click(dark.left + 10, (dark.top + dark.bottom) / 2)
      await wait(page, 80)
      const [stays, goes] = await pills(page)
      expect(stays).toEqual({ ...places[0], opacity: 1 })
      expect(goes).toMatchObject(places[1]!)
      expect(goes!.opacity).toBeCloseTo(1 - share, 2)
      await settle(page)
      expect(await pills(page)).toHaveLength(1)
      expect(await events(page)).toEqual([
        ["onValueChange", ["system", "dark"]],
        ["onValueChange", ["system"]],
      ])
      expect(await optionsNow(page)).toMatchObject({ value: ["system"] })
    })
  })

  test("chooses the first one of two items with one value, and tells the value once", async ({ open }) => {
    const twice = [...items, { value: "light", label: "Light again" }]
    await open(
      "ToggleGroup",
      { with: { ...several, items: twice, value: ["light", "light"] } },
      async (page) => {
        const pressed = () =>
          page
            .getByRole("button", { pressed: true })
            .evaluateAll((all) => all.map((one) => one.getAttribute("data-part")))
        expect(await pressed()).toEqual(["item/light"])
        await page.getByRole("button", { name: "System" }).click()
        await page.getByRole("button", { name: "Light" }).click()
        await page.getByRole("button", { name: "Light" }).click()
        expect(await events(page)).toEqual([
          ["onValueChange", ["system", "light"]],
          ["onValueChange", ["system"]],
          ["onValueChange", ["system", "light"]],
        ])
      },
    )
  })

  test("is entered with Tab at the first chosen item that is not disabled", async ({ open }) => {
    const off = items.map((item) => ({ ...item, disabled: item.value === "system" }))
    const given = { ...several, items: off, value: ["system", "dark"] }
    await open("ToggleGroup", { with: given }, async (page) => {
      await page.keyboard.press("Tab")
      expect(await focusedPart(page)).toBe("item/dark")
    })
  })

  test("is entered with Tab at the item that had the focus last, else at the first chosen one", async ({
    open,
  }) => {
    await open("ToggleGroup", { with: several }, async (page) => {
      await page.keyboard.press("Tab")
      expect(await focusedPart(page)).toBe("item/dark")
      await page.keyboard.press("ArrowLeft")
      await draw(page)
      expect(await focusedPart(page)).toBe("item/light")
      await page.evaluate(() => (document.activeElement as HTMLElement).blur())
      await page.keyboard.press("Tab")
      await draw(page)
      await page.evaluate(() => {
        const other = document.createElement("button")
        other.textContent = "Other"
        document.body.prepend(other)
        other.focus()
      })
      await page.keyboard.press("Tab")
      expect(await focusedPart(page)).toBe("item/light")
    })
    await open("ToggleGroup", { with: { ...several, value: [] } }, async (page) => {
      await page.keyboard.press("Tab")
      expect(await focusedPart(page)).toBe("item/system")
    })
  })
})

test("the focus stays with its entry when the application sorts the entries or adds one", async ({
  open,
}) => {
  for (const [kind, part] of [
    ["toggle-group", "item"],
    ["multiple", "item"],
    ["tabs", "tab"],
    ["radio-group", "ring"],
  ] as const)
    for (const order of ["bca", "cba", "xabc", "cxab"])
      await open("moving-entries", { with: { kind } }, async (page) => {
        await page.keyboard.press("Tab")
        if (kind === "multiple") await page.keyboard.press("ArrowRight")
        await draw(page)
        expect(await focusedPart(page)).toBe(`${part}/b`)
        await set(page, { order })
        await settle(page)
        expect(await focusedPart(page), `${kind}, ${order}`).toBe(`${part}/b`)
        expect(await statesOf(page, `${part}/b`)).toEqual(["focus"])
        // The next key goes from there, and Tab comes back there.
        const inOrder = await page
          .locator("[data-entry] [tabindex='0'], [data-entry][tabindex='0']")
          .evaluateAll((all) => all.map((one) => one.getAttribute("data-part")))
        expect(inOrder).toEqual([`${part}/b`])
        await page.keyboard.press("ArrowRight")
        await draw(page)
        const next = order[(order.indexOf("b") + 1) % order.length]
        expect(await focusedPart(page)).toBe(`${part}/${next}`)
      })
})

test("no key changes anything in a group that is disabled while it has the focus, or by a fieldset", async ({
  open,
}) => {
  const kinds = ["toggle-group", "tabs", "radio-group", "checkbox", "toggle", "button", "link", "switch"]
  for (const kind of kinds)
    for (const how of ["disabled", "fieldset"]) {
      await open("in-a-fieldset", { with: { kind } }, async (page) => {
        await page.keyboard.press("Tab")
        await draw(page)
        // A key is on its way while the control becomes disabled.
        await page.keyboard.down("Space")
        await set(page, { [how]: true })
        await page.keyboard.up("Space")
        for (const key of ["ArrowRight", "ArrowDown", "End", "Space", "Enter"]) await page.keyboard.press(key)
        // The browser may leave the focus there, and tells the element of a key.
        await page.evaluate(() => {
          const entry = document.querySelector("[data-pressable]")!
          for (const key of ["ArrowRight", "End"])
            entry.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }))
        })
        await settle(page)
        expect(await events(page), `${kind}, ${how}`).toEqual([])
      })
      await open("in-a-fieldset", { with: { kind, [how]: true } }, async (page) => {
        await page.keyboard.press("Tab")
        expect(await page.locator("fieldset [data-pressable]:focus").count()).toBe(0)
      })
    }
})

test("nobody gets the focus who did not have it when the entries are sorted", async ({ open }) => {
  await open("moving-entries", {}, async (page) => {
    await set(page, { order: "cba" })
    expect(await focusedPart(page)).toBe(null)
  })
})

test("Tab goes from the list to what is in the panel now, and the focus is never nowhere", async ({
  open,
}) => {
  await open("panel-that-changes", {}, async (page) => {
    await page.keyboard.press("Tab")
    await set(page, { button: true })
    await page.keyboard.press("Tab")
    expect(await focusedPart(page)).toBe("other")
    await page.keyboard.press("Shift+Tab")
    expect(await focusedPart(page)).toBe("tab/one")
    await set(page, { button: false })
    await page.keyboard.press("Tab")
    expect(await focusedPart(page)).toBe("panel/one")
    // The panel has the focus while a Button comes, and keeps it until the next Tab.
    await set(page, { button: true })
    await settle(page)
    expect(await focusedPart(page)).toBe("panel/one")
    await page.keyboard.press("Tab")
    expect(await focusedPart(page)).toBe("other")
    // And back: what had the focus is gone, and the panel takes its place.
    await set(page, { button: false })
    await settle(page)
    expect(await focusedPart(page)).toBe("panel/one")
  })
})

test.describe("an icon of the application in a pill", () => {
  /** What stands on the page of the icons, and what the second drawings are like. */
  const seen = (page: Page) =>
    page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((one) => one.id)
      const copies = [...document.querySelectorAll("[data-part^=chosenText][aria-hidden]")]
      const drawn = [...document.querySelectorAll<SVGUseElement>("[data-own=drawing] use")]
      return {
        mounts: (globalThis as never as { drawingMounts: { count: number } }).drawingMounts.count,
        repeated: ids.filter((id, index) => ids.indexOf(id) !== index),
        copies: copies.length,
        areInert: copies.every((copy) => copy.closest("[inert]") !== null),
        // A reference that leads nowhere draws nothing.
        widths: [...new Set(drawn.map((use) => Math.round(use.getBoundingClientRect().width)))],
      }
    })

  for (const kind of ["toggle-group", "tabs", "multiple"] as const)
    test(`is mounted once, and drawn a second time only while the pill passes, ${kind}`, async ({ open }) => {
      const rests = { mounts: 2, repeated: [], copies: 0, areInert: true, widths: [16] }
      await open("icon-in-a-pill", { with: { kind, value: "two" } }, async (page) => {
        const drawings = page.locator("[data-own=drawing]")
        const inkOf = (at: number) => drawings.nth(at).evaluate((svg) => getComputedStyle(svg).color)
        expect(await seen(page)).toEqual(rests)
        // The one on the pill has the colour of what stands there.
        const [on, muted] = [await colorOf(page, "primary-on"), await colorOf(page, "muted-foreground")]
        expect([await inkOf(0), await inkOf(1)]).toEqual([on, muted])
        await set(page, { value: "three" })
        for (const at of [40, 80, 120]) {
          await wait(page, 40)
          const now = await seen(page)
          expect(now, `after ${at} ms`).toMatchObject({ ...rests, copies: expect.any(Number) })
          expect(now.copies).toBeGreaterThan(0)
        }
        await settle(page)
        expect(await seen(page)).toEqual(rests)
        expect([await inkOf(0), await inkOf(1)]).toEqual([muted, on])
      })
    })

  test("keeps a changing icon and text current while the pill passes", async ({ open }) => {
    await open("icon-in-a-pill", { with: { kind: "multiple", value: "two" } }, async (page) => {
      await set(page, { value: "three" })
      await wait(page, 40)
      const copy = page.locator("[data-part='chosenText/two'][aria-hidden]")
      await page.locator("[data-part='icon/two']").evaluate((icon) => {
        icon.querySelector("use")!.setAttribute("transform", "rotate(90)")
        icon.nextElementSibling!.textContent = "TWO"
      })
      await draw(page)
      expect(await copy.locator("use").getAttribute("transform")).toBe("rotate(90)")
      expect(await copy.textContent()).toContain("TWO")
      expect((await seen(page)).mounts).toBe(2)
    })
  })

  test("does not start an application's custom element again on the way", async ({ open }) => {
    await open("icon-in-a-pill", { with: { kind: "tabs", value: "two" } }, async (page) => {
      await page.locator("[data-part='icon/two']").evaluate((icon) => {
        customElements.define(
          "own-icon",
          class extends HTMLElement {
            connectedCallback() {
              const body = document.body
              body.dataset["starts"] = String(Number(body.dataset["starts"] ?? 0) + 1)
            }
          },
        )
        const drawing = document.createElement("own-icon")
        drawing.append(...icon.childNodes)
        icon.append(drawing)
      })
      await set(page, { value: "three" })
      await wait(page, 40)
      const copy = page.locator("[data-part='chosenText/two'][aria-hidden]")
      expect(await copy.locator("svg").count()).toBe(1)
      expect(await page.locator("body").getAttribute("data-starts")).toBe("1")
    })
  })

  test("the styles of a custom icon stay inside its shadow root", async ({ open }) => {
    await open("icon-in-a-pill", { with: { kind: "tabs", value: "two" } }, async (page) => {
      await page.locator("[data-part='icon/two']").evaluate((icon) => {
        const drawing = document.createElement("own-icon")
        const root = drawing.attachShadow({ mode: "open" })
        const style = document.createElement("style")
        style.textContent = "body { --leaked: yes }"
        root.append(style, ...icon.childNodes)
        icon.append(drawing)
      })
      await set(page, { value: "three" })
      await wait(page, 40)
      const copy = page.locator("[data-part='chosenText/two'][aria-hidden]")
      expect(await copy.locator("svg").count()).toBe(1)
      expect(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--leaked"))).toBe("")
    })
  })

  test("keeps a canvas drawing visible while the pill passes", async ({ open }) => {
    await open("icon-in-a-pill", { with: { kind: "tabs", value: "two" } }, async (page) => {
      await page.locator("[data-part='icon/two']").evaluate((icon) => {
        const canvas = document.createElement("canvas")
        canvas.width = canvas.height = 16
        canvas.getContext("2d")!.fillRect(0, 0, 16, 16)
        icon.replaceChildren(canvas)
      })
      await set(page, { value: "three" })
      await wait(page, 40)
      const ink = await page
        .locator("canvas")
        .evaluateAll((all) =>
          all.map((one) => (one as HTMLCanvasElement).getContext("2d")!.getImageData(8, 8, 1, 1).data[3]),
        )
      expect(ink).toEqual([255, 255])
    })
  })

  test("takes no press, no focus and no name in its second drawing", async ({ open }) => {
    for (const kind of ["toggle-group", "tabs"] as const)
      await open("icon-in-a-pill", { with: { kind, value: "two" } }, async (page) => {
        await set(page, { value: "one" })
        await wait(page, 130)
        const pressesIt = await page.evaluate(() => {
          const copy = document.querySelector("[data-part^=chosenText][aria-hidden] [aria-label=Mine]")!
          const { left, top, width, height } = copy.getBoundingClientRect()
          return copy.contains(document.elementFromPoint(left + width / 2, top + height / 2))
        })
        expect(pressesIt).toBe(false)
        expect((await seen(page)).repeated).toEqual([])
        await expect(page.getByRole("img", { name: "Mine" })).toHaveCount(1)
        for (let presses = 0; presses < 4; presses++) {
          await page.keyboard.press("Tab")
          expect(
            await page.evaluate(() =>
              document.activeElement!.closest("[data-part^=chosenText][aria-hidden]"),
            ),
          ).toBe(null)
        }
      })
  })
})

test("a pill on its way stays in one with the colours when the entries change their places", async ({
  open,
}) => {
  for (const [kind, part] of [
    ["toggle-group", "item"],
    ["tabs", "tab"],
  ] as const)
    for (const order of ["bacdef", "dabcef", "abcxdef", "acdef"])
      await open("a-group", { with: { kind } }, async (page) => {
        await set(page, { value: "d" })
        await wait(page, 60)
        const [before] = await pills(page)
        const known = [...order].map((value) => ({ value, label: `Number ${value}` }))
        await set(page, { items: known })
        for (const at of [0, 40]) {
          if (at > 0) await wait(page, at)
          const [pill, ...others] = await pills(page)
          expect(others).toEqual([])
          if (at === 0) expect(pill!.left, order).toBeCloseTo(before!.left, 1)
          for (const { value } of known) {
            const [copy] = await inPill(page, `${part}/${value}`)
            if (!copy) continue
            const [, right, , left] = copy.clip.match(/-?[\d.]+(?=px)/g)!.map(Number)
            const entry = await boxOf(page, `${part}/${value}`)
            expect(entry.left + left!, `${order}, ${value} after ${at} ms`).toBeCloseTo(pill!.left, 1)
            expect(entry.right - right!).toBeCloseTo(pill!.left + pill!.width, 1)
          }
        }
        await settle(page)
        expect((await pills(page))[0]!.left).toBeCloseTo((await boxOf(page, `${part}/d`)).left, 1)
      })
})

test("the mark and the dot go on from where they are when the entries change their places", async ({
  open,
}) => {
  for (const [kind, part, entry] of [
    ["line", "mark", "tab/d"],
    ["radio-group", "dot", "ring/d"],
  ] as const)
    await open("a-group", { with: { kind } }, async (page) => {
      const placeOf = async (part: string) => {
        const { x, y } = await middleOf(page, part)
        return kind === "line" ? x : y
      }
      await set(page, { value: "d" })
      await wait(page, 60)
      const before = await placeOf(part)
      await set(page, { items: [..."dabcef"].map((value) => ({ value, label: `Number ${value}` })) })
      expect(await placeOf(part), kind).toBeCloseTo(before, 1)
      await settle(page)
      expect(await placeOf(part)).toBeCloseTo(await placeOf(entry), 1)
    })
})

test("each part that repeats is found by the value of its entry", async ({ open }) => {
  const textOf = (page: Page, part: string) =>
    page.evaluate((part) => stage.partCalled(part)?.textContent?.trim() ?? null, part)
  const drawn = items.map((item) => ({ ...item, icon: "eye" }))
  const chosen = { label: "Theme", items: drawn, multiple: true, value: ["light", "dark"] }
  await open("ToggleGroup", { with: chosen }, async (page) => {
    for (const { value, label } of items) {
      const isChosen = value !== "system"
      expect(await textOf(page, `chosenText/${value}`), value).toBe(isChosen ? label : null)
      await expect(page.locator(`[data-part="pill/${value}"]`)).toHaveCount(isChosen ? 1 : 0)
      const { left } = await boxOf(page, `item/${value}`)
      expect((await boxOf(page, `icon/${value}`)).left).toBeCloseTo(left + 14, 1)
      if (isChosen) expect((await boxOf(page, `pill/${value}`)).left).toBeCloseTo(left, 1)
    }
  })
  for (const { name } of GROUPS)
    await open(name, { with: { ...theme, items: drawn } }, async (page) => {
      expect(await textOf(page, "chosenText/system")).toBe("System")
      await expect(page.locator("[data-part=pill]")).toHaveCount(1)
      await expect(page.locator("[data-part='icon/dark']")).toHaveCount(1)
    })
  const described = items.map((item) => ({ ...item, description: `About ${item.label}` }))
  await open("RadioGroup", { with: { ...theme, items: described } }, async (page) => {
    for (const { value, label } of items) {
      expect(await textOf(page, `label/${value}`)).toBe(label)
      expect(await textOf(page, `description/${value}`)).toBe(`About ${label}`)
      expect(await textOf(page, `texts/${value}`)).toContain(label)
    }
  })
})

test("Tab skips a group of which every entry is disabled", async ({ open }) => {
  const off = items.map((item) => ({ ...item, disabled: true }))
  for (const { name } of GROUPS)
    await open(name, { with: { ...theme, items: off } }, async (page) => {
      await page.keyboard.press("Tab")
      expect(await page.locator("[role=radio]:focus, [role=tab]:focus").count()).toBe(0)
    })
})

test("an arrow key with Alt or Ctrl belongs to the browser", async ({ open }) => {
  for (const { name, part } of GROUPS)
    await open(name, { with: theme }, async (page) => {
      await page.keyboard.press("Tab")
      await page.keyboard.press("Control+ArrowRight")
      await page.keyboard.press("Shift+ArrowRight")
      await draw(page)
      expect(await focusedPart(page)).toBe(`${part}/system`)
      expect(await events(page)).toEqual([])
    })
})

test("with stretch all entries are equally wide, also with labels of different length", async ({ open }) => {
  const other = [
    { value: "a", label: "A" },
    ...items,
    { value: "contrast", label: "High contrast, as this device has it" },
  ]
  for (const { name, part } of GROUPS)
    for (const width of [900, 400])
      await open(
        name,
        { with: { ...theme, items: other, stretch: true }, window: { width, height: 300 } },
        async (page) => {
          const widths = await Promise.all(
            other.map(async ({ value }) => (await boxOf(page, `${part}/${value}`)).width),
          )
          for (const one of widths) expect(one).toBeCloseTo(widths[0]!, 1)
          // As wide as the widest one needs: its text and 14 on each side.
          const text = page.locator(`[data-part="${part}/contrast"] > span`).first()
          expect(widths[0]).toBeGreaterThanOrEqual((await text.boundingBox())!.width + 28)
          expect((await boxOf(page, "list")).width).toBeCloseTo(Math.min(720, width - 32), 1)
        },
      )
})

test("a narrow entry has a press area of at least 24 by 24, which no neighbour takes", async ({ open }) => {
  const narrow = ["i", "l", "j"].map((value) => ({ value, label: value }))
  for (const { name, part } of GROUPS)
    await open(name, { with: { label: "Letters", items: narrow, value: "none" } }, async (page) => {
      const { x, y } = await middleOf(page, `${part}/l`)
      for (const [across, down] of [
        [-11.5, 0],
        [11.5, 0],
        [0, -11.5],
        [0, 11.5],
      ] as const) {
        await set(page, { value: "none" })
        await page.mouse.click(x + across, y + down)
        expect((await events(page)).at(-1)).toEqual(["onValueChange", "l"])
      }
      expect(await events(page)).toHaveLength(4)
    })
})

test("the list is as wide as its content where nobody stretches it", async ({ open }) => {
  for (const { name, part } of GROUPS)
    await open(name, { with: theme }, async (page) => {
      const [list, last] = [await boxOf(page, "list"), await boxOf(page, `${part}/dark`)]
      const padding = name === "Tabs" ? 4 : 2
      expect(list.right - last.right).toBeCloseTo(padding, 1)
      expect(list.width).toBeLessThan(260)
    })
})

test("hover gives a text that is not chosen the colour foreground in 160 ms", async ({ open }) => {
  for (const { name, part } of GROUPS)
    for (const variant of name === "Tabs" ? ["pill", "line"] : [undefined])
      await open(name, { with: { ...theme, ...(variant && { variant }) } }, async (page) => {
        const color = async () => (await styleOf(page, `${part}/light`, "color"))[0]
        const muted = await colorOf(page, "muted-foreground")
        expect(await color()).toBe(muted)
        await mouseTo(page, await middleOf(page, `${part}/light`))
        expect(await statesOf(page, `${part}/light`)).toEqual(["hover"])
        await wait(page, 80)
        expect([muted, await colorOf(page, "foreground")]).not.toContain(await color())
        await wait(page, 80)
        expect(await color()).toBe(await colorOf(page, "foreground"))
      })
})

test.describe("in a room that is too narrow", () => {
  for (const [kind, part, own] of [
    ["toggle-group", "item", {}],
    ["tabs", "tab", {}],
    ["tabs", "tab", { variant: "line" }],
  ] as const)
    test(`the row scrolls to the entry with the focus and shows its line, ${kind} ${JSON.stringify(own)}`, async ({
      open,
    }) => {
      await open("in-a-narrow-room", { with: { kind, own } }, async (page) => {
        const room = await boxOf(page, "other")
        const isInside = async (value: string) => {
          const { left, right } = await boxOf(page, `${part}/${value}`)
          // Not every browser scrolls by less than 1 px.
          return left >= room.left - 1 && right <= room.right + 1
        }
        expect(await isInside("contrast")).toBe(false)
        await page.keyboard.press("Tab")
        await settle(page)
        expect(await lineAround(page, await boxOf(page, `${part}/system`))).toEqual(whole)
        await page.keyboard.press("End")
        await settle(page)
        expect(await focusedPart(page)).toBe(`${part}/contrast`)
        expect(await isInside("contrast")).toBe(true)
        expect(await isInside("system")).toBe(false)
        expect(await lineAround(page, await boxOf(page, `${part}/contrast`))).toEqual(whole)
        await page.keyboard.press("ArrowLeft")
        await settle(page)
        expect(await isInside("dark")).toBe(true)
        expect(await lineAround(page, await boxOf(page, `${part}/dark`))).toEqual(whole)
        // The page itself does not become wider.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      })
    })

  for (const [kind, part, own] of [
    ["toggle-group", "item", {}],
    ["tabs", "tab", {}],
    ["tabs", "tab", { variant: "line" }],
  ] as const)
    test(`an entry that is longer than the row fills it, with its whole line, ${kind} ${JSON.stringify(own)}`, async ({
      open,
    }) => {
      const long = [
        { value: "first", label: "First" },
        { value: "long", label: "Follow this device in its mode and in its contrast", icon: "eye" },
        { value: "last", label: "Last" },
      ]
      for (const width of [200, 233.5])
        await open(
          "in-a-narrow-room",
          { with: { kind, width, value: null, own: { ...own, items: long } } },
          async (page) => {
            await page.keyboard.press("Tab")
            await page.keyboard.press("ArrowRight")
            await wait(page, 80)
            const [list, entry] = [await boxOf(page, "list"), await boxOf(page, `${part}/long`)]
            const padding = kind === "toggle-group" ? 2 : "variant" in own ? 0 : 4
            expect(entry.width).toBeCloseTo(list.width - 2 * padding, 1)
            // Its text ends with an ellipsis, and so does the copy in the pill that passes, in the same place.
            const texts = await page
              .locator(`[data-part="${part}/long"] [data-cut-text]`)
              .evaluateAll((all) =>
                all.map((one) => {
                  const { left, right } = one.getBoundingClientRect()
                  return { left, right, isCut: one.scrollWidth > one.clientWidth }
                }),
              )
            expect(texts).toHaveLength("variant" in own ? 1 : 2)
            for (const text of texts) expect(text).toEqual({ ...texts[0]!, isCut: true })
            expect(entry.right - texts[0]!.right).toBeCloseTo("variant" in own ? 12 : 14, 1)
            await settle(page)
            expect(await lineAround(page, await boxOf(page, `${part}/long`))).toEqual(whole)
          },
        )
    })

  test("the chosen one is in view from the start, and when the application chooses", async ({ open }) => {
    for (const [kind, part] of [
      ["toggle-group", "item"],
      ["tabs", "tab"],
    ] as const)
      await open("in-a-narrow-room", { with: { kind, value: "contrast" } }, async (page) => {
        const room = await boxOf(page, "other")
        expect((await boxOf(page, `${part}/contrast`)).right).toBeLessThanOrEqual(room.right)
        await set(page, { value: "system" })
        await settle(page)
        expect((await boxOf(page, `${part}/system`)).left).toBeGreaterThanOrEqual(room.left)
        // Also while the focus is on another entry in the list, where it stays.
        await page.keyboard.press("Tab")
        await set(page, { value: "contrast" })
        await settle(page)
        expect((await boxOf(page, `${part}/contrast`)).right).toBeLessThanOrEqual(room.right + 1)
        expect(await focusedPart(page)).toBe(`${part}/system`)
        // The next key goes on from there, and brings that entry back into view.
        await page.keyboard.press("ArrowRight")
        await settle(page)
        expect(await focusedPart(page)).toBe(`${part}/light`)
        const light = await boxOf(page, `${part}/light`)
        expect(light.left).toBeGreaterThanOrEqual(room.left - 1)
        expect(light.right).toBeLessThanOrEqual(room.right + 1)
      })
  })

  test("no text is seen beside the list while no focus line is there", async ({ open }) => {
    for (const kind of ["toggle-group", "tabs"] as const)
      await open("in-a-narrow-room", { with: { kind } }, async (page) => {
        const ground = await rgbOf(page, "background")
        // At each width another piece of a letter lies on the edge.
        for (let width = 240; width < 260; width++) {
          await set(page, { width })
          const { right, top, height } = await boxOf(page, "list")
          const beside = await pixelsOf(page, { left: Math.ceil(right), top, width: 6, height })
          expect(
            beside.filter(({ color }) => !isLike(color, ground, 2)),
            `${kind}, ${width} wide`,
          ).toEqual([])
        }
      })
  })

  test("the row itself takes no focus, neither with Tab nor with a press", async ({ open }) => {
    for (const kind of ["toggle-group", "tabs"] as const) {
      const off = [1, 2, 3, 4].map((one) => ({
        value: `${one}`,
        label: `Number ${one} is off`,
        disabled: true,
      }))
      await open("in-a-narrow-room", { with: { kind, own: { items: off, value: null } } }, async (page) => {
        const body = () => page.evaluate(() => document.activeElement === document.body)
        await page.keyboard.press("Tab")
        expect(await page.evaluate(() => document.activeElement?.closest("[data-part=list]") ?? null)).toBe(
          null,
        )
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
        const { left, top, height } = await boxOf(page, "list")
        await page.mouse.click(left + 40, top + height / 2)
        await page.mouse.click(left + 40, top + 1)
        expect(await body()).toBe(true)
      })
    }
  })
})

test("two entries with one value: the first one counts, and the other one is not drawn", async ({ open }) => {
  const twice = [...items, { value: "light", label: "Light again" }]
  for (const [name, role] of [
    ["ToggleGroup", "radio"],
    ["Tabs", "tab"],
    ["RadioGroup", "radio"],
  ] as const)
    await open(name, { with: { ...theme, items: twice, value: "light" } }, async (page) => {
      const names = await page
        .getByRole(role)
        .evaluateAll((all) => all.map((one) => one.getAttribute("aria-label") ?? one.textContent))
      expect(names).toHaveLength(3)
      expect(names.join()).not.toContain("again")
      const chosen = page.locator("[aria-checked=true], [aria-selected=true]")
      await expect(chosen).toHaveCount(1)
    })
})

onServer("what is wrong with the entries is told in development builds", async ({ page, gallery }) => {
  const told: string[] = []
  page.on("console", (line) => line.type() === "warning" && told.push(line.text()))
  await page.route("**/trial", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
  )
  await page.goto(`${gallery}/trial`)
  await page.evaluate((path) => import(path), "/tests/controls/groups-in-development.ts")
  await expect(page.getByRole("radiogroup")).toHaveCount(9)
  const twice = 'two entries have the value "one", and the first one counts.'
  const unknown = 'no entry has the value "three".'
  const unnamed = "it has no label, and no Label or Field names it."
  expect(told.sort()).toEqual(
    [
      `pickman: ToggleGroup "Twice": ${twice}`,
      `pickman: RadioGroup "Radios twice": ${twice}`,
      `pickman: Tabs "Tabs twice": ${twice}`,
      `pickman: ToggleGroup "Unknown": ${unknown}`,
      `pickman: ToggleGroup "Several unknown": ${unknown}`,
      `pickman: RadioGroup "Radios unknown": ${unknown}`,
      `pickman: Tabs "Tabs unknown": ${unknown}`,
      'pickman: ToggleGroup "Icons": "Only an icon" shows only its icon, and there is none.',
      'pickman: Toggle "Alone": labelHidden is true, and there is no icon.',
      `pickman: ToggleGroup: ${unnamed}`,
      `pickman: RadioGroup: ${unnamed}`,
    ].sort(),
  )
})

test("what a server renders has its pill, its mark and its dot before any script", async ({
  asleep: { page, wake },
}) => {
  const boxes = (inside: string, of: string) =>
    page.locator(`#${inside}`).evaluate((group, of) => {
      const box = (element: Element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return { left, top, width, height }
      }
      const one = group.querySelector(`[data-part=${of}]`)!
      return { own: box(one), entry: box(group.querySelector("[aria-checked=true], [aria-selected=true]")!) }
    }, of)
  for (const time of ["before", "after"]) {
    for (const id of ["toggle-group", "tabs"]) {
      const { own, entry } = await boxes(id, "pill")
      expect(own, `${id}, ${time}`).toEqual(entry)
    }
    const line = await boxes("line", "mark")
    expect(line.own).toEqual({
      left: line.entry.left,
      width: line.entry.width,
      top: line.entry.top + line.entry.height - 1,
      height: 1,
    })
    const { own, entry } = await boxes("radio-group", "dot")
    expect(own).toEqual({ left: entry.left + 6, top: entry.top + 6, width: 8, height: 8 })
    await expect(page.locator("#checkbox path")).toBeVisible()
    await expect(page.locator("#tabs [role=tabpanel]")).toHaveText("Inside")
    if (time === "before") await wake()
  }
})

test("what a server renders has the icon of an application once, and on a pill in its colour", async ({
  asleep: { page, wake },
}) => {
  const on = await colorOf(page, "primary-on")
  for (const time of ["before", "after"]) {
    const seen = await page.locator("#icons").evaluate((icons) => {
      const drawings = [...icons.querySelectorAll("svg")]
      const chosen = icons.querySelectorAll("[aria-selected=true] svg, [aria-pressed=true] svg")
      return {
        // One with a fixed id in the first Tabs, and one in each entry of the other two groups.
        count: drawings.length,
        fixed: icons.querySelectorAll("#fixed").length,
        ids: new Set([...icons.querySelectorAll("svg [id], svg[id]")].map((one) => one.id)).size,
        widths: drawings.map((one) => one.querySelector("use, path")!.getBoundingClientRect().width),
        inks: [...chosen].map((one) => getComputedStyle(one).color),
      }
    })
    expect(seen, time).toEqual({ count: 5, fixed: 1, ids: 5, widths: Array(5).fill(16), inks: [on, on, on] })
    if (time === "before") await wake()
  }
})
