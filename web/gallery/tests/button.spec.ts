// What a case of Button cannot say: its states with a mouse and with a finger, how it moves, and what it
// is on a page of HTML. What it shares with every control stands in controls.spec.ts.

import type { Page } from "@playwright/test"

import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  finger,
  FINGER,
  middleOf,
  mouseTo,
  set,
  settle,
  statesOf,
  styleOf,
  test,
  wait,
} from "./controls/controls"
import { test as onServer } from "./gallery-server"

/** Where the springs are after 50 ms, from 0 to 1: design/vectors/springs.json. */
const PRESS_AT_50 = 0.45708
const SWAP_AT_50 = 0.437866

/** Where `standard` is after 80 of its 160 ms: design/vectors/curves.json. */
const STANDARD_AT_HALF = 0.775561

const save = { label: "Save changes" }
const focused = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("data-part") ?? null)

test.describe("the look of a Button", () => {
  test("a mouse shows hover, and then pressed until it lets go", async ({ open }) => {
    await open("Button", { with: save }, async (page) => {
      const fill = async () => (await styleOf(page, "control", "background-color"))[0]
      expect(await statesOf(page)).toEqual([])
      expect(await fill()).toBe(await colorOf(page, "primary-fill"))
      await mouseTo(page, await middleOf(page, "control"))
      await settle(page)
      expect(await statesOf(page)).toEqual(["hover"])
      expect(await fill()).toBe(await colorOf(page, "primary-hover"))
      await page.mouse.down()
      await settle(page)
      expect(await statesOf(page)).toEqual(["hover", "pressed"])
      expect(await fill()).toBe(await colorOf(page, "primary-pressed"))
      await page.mouse.up()
      await settle(page)
      expect(await statesOf(page)).toEqual(["hover"])
      await mouseTo(page, { x: 5, y: 5 })
      await settle(page)
      expect(await statesOf(page)).toEqual([])
      expect(await fill()).toBe(await colorOf(page, "primary-fill"))
    })
  })

  test("the line under a link stands where the font wants it, as in Flutter and in egui", async ({
    open,
  }) => {
    await open("Button", { with: { ...save, variant: "link" } }, async (page) => {
      await mouseTo(page, await middleOf(page, "control"))
      expect(await styleOf(page, "label", "text-decoration-line")).toEqual(["underline"])
      expect(await styleOf(page, "label", "text-underline-position")).toEqual(["from-font"])
    })
  })

  test("the right button of the mouse shows no press", async ({ open }) => {
    await open("Button", { with: save }, async (page) => {
      await mouseTo(page, await middleOf(page, "control"))
      await page.mouse.down({ button: "right" })
      await draw(page)
      expect(await statesOf(page)).toEqual(["hover"])
      await page.mouse.up({ button: "right" })
      expect(await events(page)).toEqual([])
    })
  })

  test("a colour fades in 160 ms on the curve standard, the label's too", async ({ open }) => {
    await open("Button", { with: { ...save, variant: "ghost" } }, async (page) => {
      const [muted, plain] = [await colorOf(page, "muted-foreground"), await colorOf(page, "foreground")]
      const red = (color: string) => Number(/\d+/.exec(color)![0])
      const label = async () => (await styleOf(page, "label", "color"))[0]!
      const alpha = async () => {
        const [fill] = await styleOf(page, "control", "background-color")
        return Number(/, ([\d.]+)\)$/.exec(fill!)?.[1] ?? 1)
      }
      expect(await label()).toBe(muted)
      expect(await alpha()).toBe(0)
      await mouseTo(page, await middleOf(page, "control"))
      expect(await label()).toBe(muted)
      await wait(page, 80)
      const half = red(muted) + (red(plain) - red(muted)) * STANDARD_AT_HALF
      expect(Math.abs(red(await label()) - half)).toBeLessThanOrEqual(1)
      const whole = Number(/, ([\d.]+)\)$/.exec(await colorOf(page, "hover"))![1])
      expect(await alpha()).toBeCloseTo(whole * STANDARD_AT_HALF, 2)
      await wait(page, 80)
      expect(await label()).toBe(plain)
      expect(await alpha()).toBeCloseTo(whole, 3)
    })
  })

  test("has the colours of another mode at once", async ({ open }) => {
    await open("Button", { with: { ...save, variant: "secondary" } }, async (page) => {
      await page.emulateMedia({ colorScheme: "dark" })
      await draw(page)
      expect(await styleOf(page, "control", "background-color")).toEqual([await colorOf(page, "card")])
      expect(await styleOf(page, "label", "color")).toEqual([await colorOf(page, "foreground")])
      expect((await styleOf(page, "control", "box-shadow"))[0]).toContain(await colorOf(page, "border"))
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
    })
  })

  test("a press shrinks it to 0.97 on the spring press, and it keeps its room", async ({ open }) => {
    await open("Button", { with: save }, async (page) => {
      const scale = async () => Number((await styleOf(page, "control", "scale"))[0])
      const room = () =>
        page.evaluate(() => document.querySelector<HTMLElement>("[data-part=control]")!.offsetWidth)
      const before = await room()
      await mouseTo(page, await middleOf(page, "control"))
      await page.mouse.down()
      await draw(page)
      expect(await scale()).toBe(1)
      await wait(page, 50)
      expect(await scale()).toBeCloseTo(1 - 0.03 * PRESS_AT_50, 4)
      await settle(page)
      expect(await scale()).toBe(0.97)
      expect(await room()).toBe(before)
      await page.mouse.up()
      await settle(page)
      expect(await scale()).toBe(1)
    })
  })

  test("under reduced motion the press jumps to its size", async ({ open }) => {
    await open("Button", { with: save, motion: "reduced" }, async (page) => {
      await mouseTo(page, await middleOf(page, "control"))
      await page.mouse.down()
      await draw(page)
      expect((await styleOf(page, "control", "scale"))[0]).toBe("0.97")
    })
  })

  test("an icon and the Spinner have the colour of the label in every variant and state", async ({
    open,
  }) => {
    for (const variant of ["primary", "secondary", "outline", "ghost", "destructive", "link"]) {
      await open("Button", { with: { ...save, variant, icon: "plus", loading: true } }, async (page) => {
        const colors = async () =>
          (await Promise.all(["label", "icon", "spinner"].map((part) => styleOf(page, part, "color")))).flat()
        const [label, ...others] = await colors()
        expect(others, variant).toEqual([label, label])
        await mouseTo(page, await middleOf(page, "control"))
        await settle(page)
        const [hovered, ...hoveredOthers] = await colors()
        expect(hoveredOthers, `${variant}, hover`).toEqual([hovered, hovered])
      })
    }
  })

  test("disabled dims it once and as a whole, and it shows no other state", async ({ open }) => {
    await open("Button", { with: { ...save, icon: "plus", variant: "outline" } }, async (page) => {
      await mouseTo(page, await middleOf(page, "control"))
      expect(await statesOf(page)).toEqual(["hover"])
      await set(page, { disabled: true })
      await settle(page)
      expect(await statesOf(page)).toEqual(["disabled"])
      const opacity = async (part: string) => (await styleOf(page, part, "opacity"))[0]
      const token = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--pm-opacity-disabled"),
      )
      expect(await opacity("control")).toBe(String(Number(token)))
      expect([await opacity("label"), await opacity("icon")]).toEqual(["1", "1"])
      expect((await styleOf(page, "control", "background-color"))[0]).toBe("rgba(0, 0, 0, 0)")
      // The mouse is still there when it comes back.
      await set(page, { disabled: false })
      expect(await statesOf(page)).toEqual(["hover"])
    })
  })

  test("the icon sizes are as wide as they are high, and 16 of it is the icon", async ({ open }) => {
    for (const [size, height] of [
      ["iconSm", 32],
      ["icon", 40],
      ["iconLg", 48],
    ] as const) {
      await open("Button", { with: { label: "Show key", icon: "eye", size } }, async (page) => {
        expect(await boxOf(page, "control")).toMatchObject({ width: height, height })
        const [control, icon] = [await middleOf(page, "control"), await boxOf(page, "icon")]
        expect(icon).toMatchObject({ width: 16, height: 16 })
        expect(icon.left + 8).toBeCloseTo(control.x, 1)
      })
    }
  })
})

test.describe("a Button for somebody with a text size of 200%", () => {
  const large = { ...save, icon: "eye", loading: true }

  test("has an icon and a Spinner twice as large, with the gaps it had", async ({ open }) => {
    for (const [size, twice, gap] of [
      ["sm", 28, 6],
      ["md", 32, 8],
      ["lg", 32, 8],
    ] as const) {
      await open("Button", { with: { ...large, size }, textScale: 2 }, async (page) => {
        const [spinner, icon, label] = await Promise.all(
          ["spinner", "icon", "label"].map((part) => boxOf(page, part)),
        )
        expect([spinner, icon], size).toMatchObject(Array(2).fill({ width: twice, height: twice }))
        expect(icon!.left - spinner!.right).toBeCloseTo(gap, 1)
        expect(label!.left - icon!.right).toBeCloseTo(gap, 1)
      })
    }
  })

  test("stays a circle around its icon in the icon sizes", async ({ open }) => {
    for (const [size, side] of [
      ["iconSm", 64],
      ["icon", 80],
      ["iconLg", 96],
    ] as const)
      for (const loading of [false, true])
        await open("Button", { with: { ...large, loading, size }, textScale: 2 }, async (page) => {
          expect(await boxOf(page, "control"), size).toMatchObject({ width: side, height: side })
          const drawn = await boxOf(page, loading ? "spinner" : "icon")
          expect(drawn, size).toMatchObject({ width: 32, height: 32 })
          expect(drawn.left + 16).toBeCloseTo((await middleOf(page, "control")).x, 1)
        })
  })
})

test("an icon that an application draws is as large as one of the kit, at every text size", async ({
  open,
}) => {
  const sidesAt = (textScale: number) =>
    open("own-icons", { textScale }, (page) =>
      page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll<HTMLElement>("[data-own]")].map((one) => {
            const { width, height } = one.getBoundingClientRect()
            return [one.dataset["own"], [width, height]]
          }),
        ),
      ),
    )
  const square = (side: number) => [side, side]
  const usual = { sized: 16, large: 14, loaded: 16, kept: 8, alone: 16, number: 24, px: 24 }
  const twice = { sized: 32, large: 28, loaded: 32, kept: 8, alone: 32, number: 48, px: 24 }
  const squares = (sides: { [name: string]: number }) =>
    Object.fromEntries(Object.entries(sides).map(([name, side]) => [name, square(side)]))
  expect(await sidesAt(1)).toEqual(squares(usual))
  expect(await sidesAt(2)).toEqual(squares(twice))
})

test.describe("a finger on a Button", () => {
  test("shows no hover, neither during the press nor after it, and presses once", async ({ open }) => {
    await open("Button", { with: save, user: FINGER }, async (page) => {
      const touch = await finger(page)
      const at = await middleOf(page, "control")
      await touch.down(at)
      expect(await statesOf(page)).toEqual(["pressed"])
      await touch.up()
      await settle(page)
      expect(await statesOf(page)).toEqual([])
      expect((await styleOf(page, "control", "background-color"))[0]).toBe(
        await colorOf(page, "primary-fill"),
      )
      expect(await events(page)).toEqual([["onPress"]])
    })
  })

  test("that begins to scroll ends the pressed look at once and presses nothing", async ({ open }) => {
    await open("in-a-list", { user: FINGER }, async (page) => {
      const touch = await finger(page)
      const { x, y } = await middleOf(page, "control")
      await touch.down({ x, y })
      expect(await statesOf(page)).toEqual(["pressed"])
      // The page follows the finger, so the finger stays over the Button all the way.
      for (const way of [8, 16, 24, 60, 120]) await touch.move({ x, y: y - way })
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(60)
      expect(await statesOf(page)).toEqual([])
      await touch.up()
      await settle(page)
      expect(await events(page)).toEqual([])
    })
  })

  test("that leaves it has let it go for good, also where the page does not scroll", async ({ open }) => {
    await open("Button", { with: save, user: FINGER }, async (page) => {
      await page.addStyleTag({ content: "html, body { touch-action: none }" })
      const touch = await finger(page)
      const { x, y } = await middleOf(page, "control")
      await touch.down({ x, y })
      await touch.move({ x, y: y + 10 })
      expect(await statesOf(page)).toEqual(["pressed"])
      await touch.move({ x, y: y + 60 })
      expect(await statesOf(page)).toEqual([])
      // The browser has long taken it for no tap, so nothing says that it would press.
      await touch.move({ x, y })
      expect(await statesOf(page)).toEqual([])
      await touch.up()
      expect(await events(page)).toEqual([])
    })
  })
})

test.describe("a Button that loads", () => {
  test("lets the Spinner grow from no width on the spring swap, and the label goes with it", async ({
    open,
  }) => {
    await open("Button", { with: save }, async (page) => {
      await page.keyboard.press("Tab")
      const start = await boxOf(page, "control")
      const label = await boxOf(page, "label")
      const offset = async () => {
        const [control, now] = [await boxOf(page, "control"), await boxOf(page, "label")]
        // The Button stands at the start of the page, so its own place does not change.
        expect(control.left).toBe(start.left)
        return { label: now.left - label.left, wider: control.width - start.width }
      }
      const scale = async () => Number((await styleOf(page, "spinner", "scale"))[0])

      await set(page, { loading: true })
      expect((await offset()).label).toBeCloseTo(0, 1)
      await wait(page, 50)
      // 16 of the Spinner and the gap of 8 behind it.
      expect((await offset()).label).toBeCloseTo(24 * SWAP_AT_50, 1)
      expect((await offset()).wider).toBeCloseTo(24 * SWAP_AT_50, 1)
      expect(await scale()).toBeCloseTo(0.7 + 0.3 * SWAP_AT_50, 3)
      await settle(page)
      expect(await offset()).toEqual({ label: 24, wider: 24 })
      expect(await scale()).toBe(1)
      expect(await focused(page)).toBe("control")

      await set(page, { loading: false })
      await wait(page, 50)
      expect((await offset()).label).toBeCloseTo(24 * (1 - SWAP_AT_50), 1)
      await settle(page)
      expect(await offset()).toEqual({ label: 0, wider: 0 })
      expect(await page.evaluate(() => document.querySelectorAll("[data-part=spinner]").length)).toBe(0)
      expect(await focused(page)).toBe("control")
    })
  })

  test("draws the ring and the icon as large as their places in every size", async ({ open }) => {
    for (const [size, width] of [
      ["sm", 14],
      ["md", 16],
      ["lg", 16],
      ["iconSm", 16],
      ["icon", 16],
      ["iconLg", 16],
    ] as const) {
      const drawn = (page: Page, part: string) =>
        page.evaluate((part) => {
          const place = document.querySelector(`[data-part=${part}]`)!.getBoundingClientRect()
          const svg = document.querySelector(`[data-part=${part}] svg`)!.getBoundingClientRect()
          return {
            place: [place.width, place.height],
            svg: [svg.width, svg.height],
            off: svg.top - place.top,
          }
        }, part)
      const whole = { place: [width, width], svg: [width, width], off: 0 }
      await open("Button", { with: { ...save, size, icon: "eye" } }, async (page) => {
        expect(await drawn(page, "icon"), size).toEqual(whole)
      })
      await open("Button", { with: { ...save, size, loading: true } }, async (page) => {
        expect(await drawn(page, "spinner"), size).toEqual(whole)
      })
    }
  })

  test("shows no part of the Spinner over the label while it grows", async ({ open }) => {
    await open("Button", { with: save }, async (page) => {
      await set(page, { loading: true })
      await wait(page, 50)
      const seen = await page.evaluate(() => {
        const spinner = document.querySelector("[data-part=spinner]")!
        const room = spinner.parentElement!
        return { overflow: getComputedStyle(room).overflowX, end: room.getBoundingClientRect().right }
      })
      expect(seen.overflow).toBe("clip")
      expect(seen.end).toBeLessThanOrEqual((await boxOf(page, "label")).left)
    })
  })

  test("is there at once when it loads from the start, and jumps under reduced motion", async ({ open }) => {
    await open("Button", { with: { ...save, loading: true } }, async (page) => {
      expect(await boxOf(page, "spinner")).toMatchObject({ width: 16, height: 16 })
    })
    await open("Button", { with: save, motion: "reduced" }, async (page) => {
      const before = await boxOf(page, "label")
      await set(page, { loading: true })
      expect((await boxOf(page, "label")).left - before.left).toBe(24)
    })
  })

  test("puts the Spinner before the icon, and the icon before the label", async ({ open }) => {
    await open(
      "Button",
      { with: { ...save, loading: true, icon: "plus", iconEnd: "chevron" } },
      async (page) => {
        const [control, spinner, icon, label] = await Promise.all(
          ["control", "spinner", "icon", "label"].map((part) => boxOf(page, part)),
        )
        expect(spinner!.left - control!.left).toBe(20)
        expect(icon!.left - spinner!.right).toBeCloseTo(8, 1)
        expect(label!.left - icon!.right).toBeCloseTo(8, 1)
        const last = await page.evaluate(() => {
          const icons = [...document.querySelectorAll("[data-part=icon]")]
          return icons.map((one) => one.getBoundingClientRect().left)
        })
        expect(last).toHaveLength(2)
        expect(last[1]! - label!.right).toBeCloseTo(8, 1)
      },
    )
  })

  test("has the Spinner in the place of the icon in the icon sizes, inside the same 16", async ({ open }) => {
    const options = { label: "Show key", icon: "eye", iconEnd: "chevron", size: "icon" }
    await open("Button", { with: options }, async (page) => {
      const icon = await boxOf(page, "icon")
      expect(await page.evaluate(() => document.querySelectorAll("[data-part=icon]").length)).toBe(1)
      await set(page, { loading: true })
      await wait(page, 50)
      expect((await boxOf(page, "control")).width).toBe(40)
      expect((await boxOf(page, "icon")).left - icon.left).toBeCloseTo(16 * SWAP_AT_50, 1)
      await settle(page)
      expect(await boxOf(page, "spinner")).toEqual(icon)
      expect(await page.evaluate(() => document.querySelectorAll("[data-part=icon]").length)).toBe(0)
    })
  })

  test("takes no press and shows none, and keeps its hover", async ({ open }) => {
    await open("Button", { with: { ...save, loading: true } }, async (page) => {
      await mouseTo(page, await middleOf(page, "control"))
      await page.mouse.down()
      await draw(page)
      expect(await statesOf(page)).toEqual(["hover"])
      await page.mouse.up()
      await page.keyboard.press("Tab")
      await page.keyboard.press("Space")
      expect(await events(page)).toEqual([])
    })
  })

  test("does not send its form, also not for Enter in a field, and nothing around it hears a click", async ({
    open,
  }) => {
    await open("in-a-form", { with: { loading: true } }, async (page) => {
      await page.evaluate(() =>
        document.body.addEventListener("click", () => document.body.setAttribute("data-heard", "")),
      )
      const { x, y } = await middleOf(page, "control")
      await page.mouse.click(x, y)
      expect(await page.evaluate(() => document.body.hasAttribute("data-heard"))).toBe(false)
      await page.getByRole("textbox", { name: "Note" }).press("Enter")
      expect(await events(page)).toEqual([])
      await set(page, { loading: false })
      await page.mouse.click(x, y)
      expect((await events(page)).map(([event]) => event)).toEqual(["onSubmit"])
    })
  })
})

test.describe("a Button for a screen reader", () => {
  const told = async (page: Page) => {
    const session = await page.context().newCDPSession(page)
    const { nodes } = await session.send("Accessibility.getFullAXTree")
    const node = nodes.find(({ role }) => ["button", "link"].includes(String(role?.value)))
    const states = (node?.properties ?? []).filter(({ value }) => value.value === true || value.value === 1)
    return {
      name: node?.name?.value,
      states: states.map(({ name }) => name).filter((name) => name !== "focusable"),
    }
  }

  test("is not busy while it does not load", async ({ open }) => {
    await open("Button", { with: save }, async (page) => {
      expect(await told(page)).toEqual({ name: "Save changes", states: [] })
      await set(page, { loading: true })
      expect(await told(page)).toEqual({ name: "Save changes", states: ["busy"] })
      await set(page, { loading: false })
      expect(await told(page)).toEqual({ name: "Save changes", states: [] })
    })
  })

  test("has its whole label when the room is too small, which ends with an ellipsis", async ({ open }) => {
    const label = "Save changes and run the tests of every project on this device"
    const options = { label, icon: "plus", iconEnd: "chevron" }
    await open("Button", { with: options, window: { width: 320, height: 200 } }, async (page) => {
      const [control, icon, text] = [
        await boxOf(page, "control"),
        await boxOf(page, "icon"),
        await boxOf(page, "label"),
      ]
      // The page has 16 on each side.
      expect(control).toMatchObject({ left: 16, right: 304, height: 40 })
      expect(icon).toMatchObject({ width: 16 })
      const ends = await styleOf(page, "label", "text-overflow", "overflow-x", "white-space-collapse")
      expect(ends.slice(0, 2)).toEqual(["ellipsis", "hidden"])
      expect(
        await page.evaluate(() => {
          const label = document.querySelector("[data-part=label]")!
          return label.scrollWidth > label.clientWidth
        }),
      ).toBe(true)
      expect(text.right).toBeLessThanOrEqual(control.right - 20 - 16 - 8 + 0.1)
      expect((await told(page)).name).toBe(label)
    })
  })
})

test.describe("a Button on a page of HTML", () => {
  const element = (page: Page) =>
    page.evaluate(() => {
      const control = document.querySelector("[data-part=control]")!
      const named = Object.fromEntries([...control.attributes].map(({ name, value }) => [name, value]))
      return { tag: control.localName, ...named } as Record<string, string>
    })

  test("sends its form only as `submit`", async ({ open }) => {
    await open("Button", { with: save }, async (page) => {
      expect(await element(page)).toMatchObject({ tag: "button", type: "button" })
    })
    await open("in-a-form", {}, async (page) => {
      const { x, y } = await middleOf(page, "control")
      await page.mouse.click(x, y)
      expect(await events(page)).toEqual([["onSubmit", { sound: "on", note: "none" }]])
    })
  })

  test("is a link with `href`, and leads there", async ({ open }) => {
    await open("Button", { with: { ...save, href: "#sessions" } }, async (page) => {
      expect(await element(page)).toMatchObject({ tag: "a", href: "#sessions" })
      expect(await element(page)).not.toHaveProperty("type")
      await page.keyboard.press("Tab")
      expect(await focused(page)).toBe("control")
      await page.keyboard.press("Enter")
      // Playwright hears that the page has moved a moment after it hears that the key has been pressed.
      await expect.poll(() => new URL(page.url()).hash).toBe("#sessions")
      expect(await events(page)).toEqual([["onPress"]])
    })
  })

  test("is not pressed by Space with `href`, as no link is", async ({ open }) => {
    await open("Button", { with: { ...save, href: "#sessions" } }, async (page) => {
      await page.keyboard.press("Tab")
      expect(await focused(page)).toBe("control")
      await page.keyboard.press("Space")
      await settle(page)
      expect(await events(page)).toEqual([])
      expect(new URL(page.url()).hash).toBe("")
    })
  })

  test("leads nowhere with `href` and `disabled`, and Tab skips it", async ({ open }) => {
    await open("Button", { with: { ...save, href: "#sessions", disabled: true } }, async (page) => {
      const control = page.getByRole("link", { name: "Save changes", disabled: true })
      await expect(control).toHaveCount(1)
      const { x, y } = await middleOf(page, "control")
      await page.mouse.click(x, y)
      await page.keyboard.press("Tab")
      expect(await focused(page)).toBe(null)
      expect(new URL(page.url()).hash).toBe("")
      expect(await events(page)).toEqual([])
    })
  })

  test("leads nowhere with `href` while it loads, and keeps the focus", async ({ open }) => {
    await open("Button", { with: { ...save, href: "#sessions" } }, async (page) => {
      await page.keyboard.press("Tab")
      await set(page, { loading: true })
      expect(await focused(page)).toBe("control")
      // The middle button of the mouse asks no script before it opens a link.
      expect(await element(page)).not.toHaveProperty("href")
      await page.keyboard.press("Enter")
      const { x, y } = await middleOf(page, "control")
      await page.mouse.click(x, y)
      await settle(page)
      // The page is asked itself: right after a click, Playwright would not know yet that it has moved.
      expect(await page.evaluate(() => location.hash)).toBe("")
      expect(await events(page)).toEqual([])
      await expect(page.getByRole("link", { name: "Save changes" })).toHaveCount(1)
      await set(page, { loading: false })
      expect(await focused(page)).toBe("control")
      await page.keyboard.press("Enter")
      await expect.poll(() => new URL(page.url()).hash).toBe("#sessions")
    })
  })

  test("hands on the attributes that it does not know, and keeps what makes it a Button", async ({
    open,
  }) => {
    const given = { class: "mine", style: "margin-top: 3px", id: "save", title: "Now", "data-part": "close" }
    await open("Button", { with: { ...save, ...given } }, async (page) => {
      const button = page.locator("#save")
      expect(await button.getAttribute("title")).toBe("Now")
      expect(await button.getAttribute("data-part")).toBe("close")
      expect(await button.evaluate((one) => getComputedStyle(one).marginTop)).toBe("3px")
      expect((await button.getAttribute("class"))!.split(" ")).toEqual(
        expect.arrayContaining(["pm-button", "pm-button-control", "mine"]),
      )
      expect(await button.evaluate((one) => (one as HTMLElement).offsetHeight)).toBe(40)
    })
  })

  test("the style of the application wins over that of the kit", async ({ open }) => {
    await open("Button", { with: { ...save, class: "mine" } }, async (page) => {
      await page.addStyleTag({ content: ".mine { background-color: rgb(1, 2, 3); transition: none }" })
      expect(await styleOf(page, "control", "background-color")).toEqual(["rgb(1, 2, 3)"])
    })
  })
})

onServer("an icon size without an icon is reported in development builds", async ({ page, gallery }) => {
  const told: string[] = []
  page.on("console", (line) => line.type() === "warning" && told.push(line.text()))
  await page.route("**/trial", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
  )
  await page.goto(`${gallery}/trial`)
  await page.evaluate((path) => import(path), "/tests/controls/in-development.ts")
  await expect(page.getByRole("button")).toHaveCount(4)
  expect(told).toEqual(['pickman: Button "More": the size icon shows only an icon, and there is none.'])
})
