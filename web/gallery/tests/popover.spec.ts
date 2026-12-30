// What a Popover owes that no case can say: where it stands, how it moves, and who has the focus. All of it
// holds for every other panel too, because it stands in the shared parts.

import type { Page } from "@playwright/test"

import { transitionAt, type Timed } from "../../svelte/src/behavior/spring"
import { popoverMotion } from "../../svelte/src/popover/look"
import {
  boxOf,
  draw,
  events,
  expect,
  FINGER,
  finger,
  middleOf,
  set,
  settle,
  test,
  wait,
} from "./controls/controls"
import { timesHeard } from "./controls/heard"
import { wholeLine, lineAround } from "./controls/pixels"
import { test as onGallery } from "./gallery-server"
import type { Stage } from "./runner/page"

declare const stage: Stage

const SIDES = ["top", "right", "bottom", "left"] as const
type Side = (typeof SIDES)[number]

/** The contract: 8 to the trigger and to every edge of the window. */
const APART = 8
const WINDOW = { width: 600, height: 400 }

const focusedPart = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement
    const use = element?.closest("[data-use]")?.getAttribute("data-use")
    return [use, element?.getAttribute("data-part") ?? element?.tagName].filter(Boolean).join(".")
  })

const isThere = (page: Page, part = "panel") =>
  page.evaluate((part) => stage.partCalled(part) !== undefined, part)

/** The panel as it is drawn now: its opacity, its scale, its way, and the point that it grows from. */
const drawnNow = (page: Page) =>
  page.evaluate(() => {
    const panel = stage.partCalled("panel")!
    const { opacity, scale, translate, transformOrigin } = getComputedStyle(panel)
    const [x = 0, y = 0] = translate === "none" ? [] : translate.split(" ").map(parseFloat)
    const { offsetWidth, offsetHeight } = panel as HTMLElement
    const [left, top] = transformOrigin.split(" ").map(parseFloat) as [number, number]
    return {
      opacity: Number(opacity),
      scale: scale === "none" ? 1 : Number(scale),
      x,
      y,
      origin: [Math.round((left / offsetWidth) * 2) / 2, Math.round((top / offsetHeight) * 2) / 2],
    }
  })

async function press(page: Page, part: string) {
  const { x, y } = await middleOf(page, part)
  await page.mouse.click(x, y)
  await draw(page)
}

async function key(page: Page, name: string) {
  await page.keyboard.press(name)
  await draw(page)
}

/** The distance between the trigger and the panel, along the side on which it stands. */
async function placeOf(page: Page) {
  const [trigger, panel] = [await boxOf(page, "control"), await boxOf(page, "panel")]
  const apart: Record<Side, number> = {
    top: trigger.top - panel.bottom,
    right: panel.left - trigger.right,
    bottom: panel.top - trigger.bottom,
    left: trigger.left - panel.right,
  }
  const [side, distance] = Object.entries(apart).sort(([, one], [, other]) => other - one)[0]!
  return { side, distance, trigger, panel }
}

const near = (value: number, to: number) => Math.abs(value - to) <= 0.6

/** Whether the panel keeps its distance to the trigger and to every edge of the window. */
async function expectInPlace(page: Page, side: Side) {
  const { side: found, distance, panel, trigger } = await placeOf(page)
  expect(found).toBe(side)
  expect(near(distance, APART), `${distance} to the trigger`).toBe(true)
  const { clientWidth, clientHeight } = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    clientHeight: innerHeight,
  }))
  const edges = [panel.left, panel.top, clientWidth - panel.right, clientHeight - panel.bottom]
  for (const edge of edges) expect(edge, `the edges ${edges.join(", ")}`).toBeGreaterThanOrEqual(APART - 0.6)
  return { panel, trigger }
}

test.describe("where a panel stands", () => {
  for (const side of SIDES)
    test(`beside its trigger, along its start, its middle or its end: ${side}`, async ({ open }) => {
      for (const align of ["start", "center", "end"] as const)
        await open(
          "a-popover",
          { window: WINDOW, with: { open: true, side, align, left: 250 } },
          async (page) => {
            const { panel, trigger } = await expectInPlace(page, side)
            const [from, to] =
              side === "top" || side === "bottom"
                ? (["left", "right"] as const)
                : (["top", "bottom"] as const)
            const along = {
              start: panel[from] - trigger[from],
              center: (panel[from] + panel[to] - trigger[from] - trigger[to]) / 2,
              end: panel[to] - trigger[to],
            }
            expect(near(along[align], 0), `${align} is off by ${along[align]}`).toBe(true)
          },
        )
    })

  test("along the end of its trigger on the left, where one reads from right to left", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, dir: "rtl", left: 250 } }, async (page) => {
      const { panel, trigger } = await expectInPlace(page, "bottom")
      expect(near(panel.right, trigger.right)).toBe(true)
    })
  })

  /** Near the edge at which there is no room for it. */
  const AT_THE_EDGE: Record<Side, { left?: number; top?: number }> = {
    top: { top: 30 },
    right: { left: 480 },
    bottom: { top: 340 },
    left: { left: 20 },
  }
  const OPPOSITE = { top: "bottom", right: "left", bottom: "top", left: "right" } as const

  for (const side of SIDES)
    test(`on the other side when only that has room for it: ${side}`, async ({ open }) => {
      const given = { open: true, side, ...AT_THE_EDGE[side] }
      await open("a-popover", { window: WINDOW, with: given }, async (page) => {
        await expectInPlace(page, OPPOSITE[side])
      })
    })

  for (const side of SIDES)
    test(`moved along its trigger as far as the edges ask: ${side}`, async ({ open }) => {
      const isUpright = side === "top" || side === "bottom"
      const ends = isUpright ? [{ left: -40 }, { left: 520 }] : [{ top: -10 }, { top: 375 }]
      const size = isUpright ? { width: 200 } : { height: 120, width: 100 }
      for (const align of ["start", "center", "end"] as const)
        for (const [at, end] of ends.entries()) {
          const given = { open: true, side, align, left: 250, ...size, ...end }
          await open("a-popover", { window: WINDOW, with: given }, async (page) => {
            const { panel, trigger } = await expectInPlace(page, side)
            const [from, to] = isUpright ? (["left", "right"] as const) : (["top", "bottom"] as const)
            const length = isUpright ? WINDOW.width : WINDOW.height
            // Only what does not fit is moved: the end of a trigger may have room for it.
            const own =
              align === "start"
                ? trigger[from]
                : align === "end"
                  ? trigger[to] - (panel[to] - panel[from])
                  : (trigger[from] + trigger[to] - panel[to] + panel[from]) / 2
            const least = APART
            const most = length - APART - (panel[to] - panel[from])
            const wanted = Math.min(Math.max(own, least), most)
            expect(near(panel[from], wanted), `${align} ${at}: ${panel[from]}, not ${wanted}`).toBe(true)
          })
        }
    })

  test("in the corner of the window, where it has to do both", async ({ open }) => {
    const given = { open: true, left: 520, top: 340, width: 200 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      const { panel } = await expectInPlace(page, "top")
      expect(near(panel.right, WINDOW.width - APART)).toBe(true)
    })
  })

  test("on the longer side when it is too high for both, where it scrolls inside", async ({ open }) => {
    for (const [side, top, longer] of [
      ["bottom", 120, "bottom"],
      ["top", 120, "bottom"],
      ["bottom", 260, "top"],
      ["top", 260, "top"],
    ] as const)
      await open(
        "a-popover",
        { window: WINDOW, with: { open: true, side, top, height: 900 } },
        async (page) => {
          const { panel, trigger } = await expectInPlace(page, longer)
          const room = longer === "top" ? trigger.top : WINDOW.height - trigger.bottom
          expect(near(panel.height, room - 2 * APART)).toBe(true)
          const scrolled = await page.evaluate(() => {
            const panel = stage.partCalled("panel")!
            panel.scrollTop = 1e6
            return [panel.scrollTop + panel.clientHeight, panel.scrollHeight]
          })
          expect(near(scrolled[0]!, scrolled[1]!)).toBe(true)
          expect(scrolled[1]).toBeGreaterThan(900)
        },
      )
  })

  test("where the user has scrolled it to, whatever changes in it and around it", async ({ open }) => {
    for (const side of SIDES)
      for (const top of [120, 260])
        await open(
          "a-popover",
          { window: WINDOW, with: { open: true, side, top, left: 250, height: 900, page: 3000 } },
          async (page) => {
            const scrolledTo = () => page.evaluate(() => Math.round(stage.partCalled("panel")!.scrollTop))
            await page.evaluate(() => void (stage.partCalled("panel")!.scrollTop = 300))
            await draw(page)
            const changes: [string, () => Promise<unknown>][] = [
              ["its content", () => set(page, { height: 1000 })],
              ["the page scrolls", () => page.evaluate(() => window.scrollTo(0, 20))],
              ["the window", () => page.setViewportSize({ width: 580, height: 420 })],
            ]
            for (const [name, change] of changes) {
              await change()
              await draw(page)
              expect(await scrolledTo(), `${name}, ${side} at ${top}`).toBe(300)
            }
          },
        )
  })

  test("on the left and on the right in the whole height of the window, and no higher", async ({ open }) => {
    for (const side of ["left", "right"] as const)
      await open(
        "a-popover",
        { window: WINDOW, with: { open: true, side, left: 250, height: 900 } },
        async (page) => {
          const { panel } = await expectInPlace(page, side)
          expect(near(panel.height, WINDOW.height - 2 * APART)).toBe(true)
        },
      )
  })

  test("no wider than its contract says, nor than a narrow window", async ({ open }) => {
    for (const [width, wanted] of [
      [600, 320],
      [280, 280 - 2 * APART],
    ] as const)
      await open(
        "a-popover",
        { window: { width, height: 400 }, with: { open: true, left: 100, width: 700 } },
        async (page) => {
          const { panel } = await expectInPlace(page, "bottom")
          expect(near(panel.width, wanted)).toBe(true)
        },
      )
  })

  test("above the keyboard of a phone also when that covers its trigger", async ({ open }) => {
    for (const side of SIDES)
      for (const align of ["start", "center", "end"] as const)
        await open(
          "a-popover",
          { window: WINDOW, with: { open: true, side, align, left: 250, top: 330 } },
          async (page) => {
            await page.evaluate(() => {
              Object.defineProperty(visualViewport!, "height", {
                value: innerHeight - 200,
                configurable: true,
              })
              visualViewport!.dispatchEvent(new Event("resize"))
            })
            await draw(page)
            const { top, bottom, height } = await boxOf(page, "panel")
            expect(near(bottom, 200 - APART), `${side} ${align} ends at ${bottom}`).toBe(true)
            expect(top).toBeGreaterThanOrEqual(APART)
            expect(near(height, 92)).toBe(true)
          },
        )
  })

  test("at the free edge while a bar or the keyboard only covers its trigger, and at its trigger again once that is out of the window", async ({
    open,
  }) => {
    test.slow()
    /** What covers the window, and where the trigger stands on the page, so that it is covered at `covered`. */
    const trials = [
      { by: "a bar below", top: 1350, covered: 1000, gone: 900 },
      { by: "a bar above", top: 1010, covered: 1000, gone: 1100 },
      { by: "the keyboard", top: 1350, covered: 1000, gone: 900 },
    ] as const
    for (const { by, top, covered, gone } of trials)
      for (const side of SIDES)
        for (const align of ["start", "center", "end"] as const) {
          const name = `${by}, ${side} ${align}`
          const given = { open: true, side, align, left: 250, top, page: 3000 }
          await open("a-popover", { window: WINDOW, with: given }, async (page) => {
            await page.evaluate((by) => {
              const root = document.documentElement.style
              if (by === "a bar below") root.setProperty("--pm-safe-bottom", "60px")
              if (by === "a bar above") root.setProperty("--pm-safe-top", "60px")
              if (by !== "the keyboard") return
              Object.defineProperty(visualViewport!, "height", {
                value: innerHeight - 60,
                configurable: true,
              })
              visualViewport!.dispatchEvent(new Event("resize"))
            }, by)
            const scrollTo = async (y: number) => {
              await page.evaluate((y) => window.scrollTo(0, y), y)
              await draw(page)
              return await placeOf(page)
            }
            const { panel } = await scrollTo(covered)
            const free = by === "a bar above" ? panel.top - 60 : WINDOW.height - 60 - panel.bottom
            expect(near(free, APART), `${name}: ${free} to the free edge`).toBe(true)
            const { distance, panel: out, trigger } = await scrollTo(gone)
            expect(near(distance, APART), `${name}: ${distance} to the trigger outside`).toBe(true)
            // At its side it goes along too.
            expect(out.bottom, name).toBeGreaterThanOrEqual(trigger.top - APART - 0.6)
            expect(out.top, name).toBeLessThanOrEqual(trigger.bottom + APART + 0.6)
          })
        }
  })

  test("outside of what a device takes of its window, such as a notch and the bar at the lower edge", async ({
    open,
  }) => {
    const safe = { top: 40, right: 50, bottom: 30, left: 60 }
    /** The trigger near an edge along which the panel then moves, or on the longer side of which it scrolls. */
    const trials = [
      { side: "bottom", align: "start", left: 480, width: 200, edge: "right" },
      { side: "bottom", align: "end", left: 20, width: 200, edge: "left" },
      { side: "bottom", align: "center", left: 480, width: 200, edge: "right" },
      { side: "bottom", align: "start", dir: "rtl", left: 480, width: 200, edge: "left" },
      { side: "right", align: "start", left: 250, top: 330, edge: "bottom" },
      { side: "left", align: "end", left: 280, top: 20, edge: "top" },
      { side: "bottom", align: "start", top: 120, height: 900, edge: "bottom" },
      { side: "top", align: "start", top: 260, height: 900, edge: "top" },
    ] as const
    for (const { edge, ...given } of trials)
      await open("a-popover", { window: WINDOW, with: { open: true, ...given } }, async (page) => {
        await page.evaluate((safe) => {
          for (const [side, length] of Object.entries(safe))
            document.documentElement.style.setProperty(`--pm-safe-${side}`, `${length}px`)
        }, safe)
        await draw(page)
        const { left, top, right, bottom } = await boxOf(page, "panel")
        const apart = { left, top, right: WINDOW.width - right, bottom: WINDOW.height - bottom }
        expect(near(apart[edge], safe[edge] + APART), `${JSON.stringify(given)}: ${apart[edge]}`).toBe(true)
      })
  })

  test("in its place again when its content gets larger or smaller, without a movement", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, top: 200, height: 40 } }, async (page) => {
      await expectInPlace(page, "bottom")
      await set(page, { height: 160 })
      const { panel: high } = await expectInPlace(page, "top")
      await set(page, { height: 900 })
      await expectInPlace(page, "top")
      await set(page, { height: 160 })
      const { panel: again } = await expectInPlace(page, "top")
      expect(near(again.height, high.height)).toBe(true)
      expect(await drawnNow(page)).toMatchObject({ opacity: 1, scale: 1, x: 0, y: 0 })
      expect(await page.evaluate(() => stage.asksForFrames())).toBe(false)
    })
  })

  test("above the keyboard of a phone, which does not make the window shorter", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { top: 120, height: 60 } }, async (page) => {
      await press(page, "control")
      await settle(page)
      await expectInPlace(page, "bottom")
      await page.evaluate(() => {
        Object.defineProperty(visualViewport!, "height", { value: innerHeight - 200, configurable: true })
        visualViewport!.dispatchEvent(new Event("resize"))
      })
      await draw(page)
      // 200 are left. Its own 92 and twice 8 have no room below the trigger, and above it they do.
      expect((await placeOf(page)).side).toBe("top")
    })
  })
})

test.describe("a panel stays at its trigger", () => {
  test("while the page scrolls, also out of the window, and changes its side on the way", async ({
    open,
  }) => {
    const given = { open: true, top: 300, page: 3000 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      const scrollTo = async (y: number) => {
        await page.evaluate((y) => window.scrollTo(0, y), y)
        await draw(page)
        const { distance, side } = await placeOf(page)
        expect(near(distance, APART), `${distance} at ${y}`).toBe(true)
        return side
      }
      expect(await scrollTo(0)).toBe("top")
      expect(await scrollTo(290)).toBe("bottom")
      expect(await scrollTo(900)).toBe("bottom")
      await scrollTo(200)
      expect(await isThere(page)).toBe(true)
      expect(await events(page)).toEqual([])
    })
  })

  test("while an area around it scrolls", async ({ open }) => {
    const given = { open: true, top: 100, area: 260 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      for (const y of [0, 60, 90]) {
        await page.evaluate((y) => (stage.partCalled("area")!.scrollTop = y), y)
        await draw(page)
        expect(near((await placeOf(page)).distance, APART)).toBe(true)
      }
      // The area hides its trigger now, and the panel neither goes nor closes.
      await page.evaluate(() => (stage.partCalled("area")!.scrollTop = 200))
      await draw(page)
      expect(near((await placeOf(page)).distance, APART)).toBe(true)
      expect(await page.evaluate(() => stage.isSeen("panel"))).toBe(true)
    })
  })

  test("when the window changes", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, left: 380, width: 160 } }, async (page) => {
      await expectInPlace(page, "bottom")
      await page.setViewportSize({ width: 480, height: 300 })
      await draw(page)
      const { panel } = await expectInPlace(page, "top")
      expect(near(panel.right, 480 - APART)).toBe(true)
    })
  })

  test("and in the window, as soon as the page has scrolled as far as that", async ({ open }) => {
    // At its side it slides along the trigger, and has to slide back again.
    const given = { open: true, side: "right", left: 200, top: 360, height: 120, page: 3000 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      const alongAt = async (y: number) => {
        await page.evaluate((y) => window.scrollTo(0, y), y)
        await draw(page)
        const { panel, trigger } = await expectInPlace(page, "right")
        return panel.top - trigger.top
      }
      expect(await alongAt(0)).toBeLessThan(-50)
      expect(near(await alongAt(250), 0)).toBe(true)
      expect(await alongAt(370)).toBeGreaterThan(5)
      expect(near(await alongAt(200), 0)).toBe(true)
    })
  })

  test("and leaves the window with it, on whichever side it stands", async ({ open }) => {
    for (const side of SIDES)
      for (const align of ["start", "center", "end"] as const)
        await open(
          "a-popover",
          { window: WINDOW, with: { open: true, side, align, left: 250, top: 900, page: 3000 } },
          async (page) => {
            for (const y of [0, 1500]) {
              await page.evaluate((y) => window.scrollTo(0, y), y)
              await draw(page)
              const { distance, panel, trigger } = await placeOf(page)
              expect(near(distance, APART), `${side} ${align} at ${y}: ${distance}`).toBe(true)
              // It still stands beside some of its trigger, or begins where that ends.
              expect(panel.bottom).toBeGreaterThanOrEqual(trigger.top - APART - 0.6)
              expect(panel.top).toBeLessThanOrEqual(trigger.bottom + APART + 0.6)
              expect(panel.right).toBeGreaterThanOrEqual(trigger.left - APART - 0.6)
              expect(panel.left).toBeLessThanOrEqual(trigger.right + APART + 0.6)
            }
          },
        )
  })

  test("when it opens on a page that has scrolled", async ({ open }) => {
    for (const [top, side] of [
      [850, "bottom"],
      [1050, "top"],
    ] as const)
      await open("a-popover", { window: WINDOW, with: { top, page: 3000 } }, async (page) => {
        await page.evaluate(() => window.scrollTo(0, 700))
        await draw(page)
        await press(page, "control")
        await settle(page)
        await expectInPlace(page, side)
      })
  })

  test("when something above it gets larger", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, top: 100 } }, async (page) => {
      await expectInPlace(page, "bottom")
      await set(page, { top: 260 })
      // The browser tells of it when it has drawn the page.
      await expect.poll(async () => near((await placeOf(page)).distance, APART)).toBe(true)
      await expectInPlace(page, "top")
    })
  })
})

/** Where a movement of the contract is after a time. */
const at = ({ from, to, transition }: { from: number; to: number; transition: unknown }, ms: number) =>
  transitionAt(transition as Timed, { position: from, target: to, speed: 0 }, ms).position

const opens = {
  opacity: popoverMotion.panelOpacityWhenItOpens,
  scale: popoverMotion.panelScaleWhenItOpens,
  away: popoverMotion.panelYWhenItOpens,
}
const closes = {
  opacity: popoverMotion.panelOpacityWhenItCloses,
  scale: popoverMotion.panelScaleWhenItCloses,
  away: popoverMotion.panelYWhenItCloses,
}

/** Which way is away from the trigger, and the corner at the trigger for `align` start. */
const AWAY = {
  bottom: { x: 0, y: 1, origin: [0, 0] },
  top: { x: 0, y: -1, origin: [0, 1] },
  right: { x: 1, y: 0, origin: [0, 0] },
  left: { x: -1, y: 0, origin: [1, 0] },
} as const

test.describe("how a panel moves", () => {
  type Now = Awaited<ReturnType<typeof drawnNow>>

  function expectAt(now: Now, movement: typeof opens | typeof closes, ms: number, side: Side) {
    const { x, y, origin } = AWAY[side]
    const away = at(movement.away, ms)
    expect(now.opacity, `opacity after ${ms}`).toBeCloseTo(at(movement.opacity, ms), 3)
    expect(now.scale, `scale after ${ms}`).toBeCloseTo(at(movement.scale, ms), 3)
    expect(now.x, `x after ${ms}`).toBeCloseTo(x * away, 2)
    expect(now.y, `y after ${ms}`).toBeCloseTo(y * away, 2)
    expect(now.origin).toEqual(origin)
  }

  for (const side of SIDES)
    test(`away from its trigger, in and out: ${side}`, async ({ open }) => {
      // The numbers of the ticket, so that nothing here only repeats the contract.
      expect(opens).toMatchObject({ opacity: { from: 0 }, scale: { from: 0.94 }, away: { from: -6 } })
      expect(closes).toMatchObject({ opacity: { to: 0 }, scale: { to: 0.97 }, away: { to: 3 } })
      await open("a-popover", { window: WINDOW, with: { side, left: 250 } }, async (page) => {
        await press(page, "control")
        expectAt(await drawnNow(page), opens, 0, side)
        await wait(page, 60)
        expectAt(await drawnNow(page), opens, 60, side)
        await wait(page, 80)
        expect((await drawnNow(page)).opacity).toBe(1)
        expectAt(await drawnNow(page), opens, 140, side)
        await wait(page, 60)
        expect(await drawnNow(page)).toMatchObject({ opacity: 1, scale: 1, x: 0, y: 0 })
        expect(await page.evaluate(() => stage.asksForFrames())).toBe(false)

        await key(page, "Escape")
        await wait(page, 40)
        expectAt(await drawnNow(page), closes, 40, side)
        await wait(page, 79)
        expect(await isThere(page)).toBe(true)
        await wait(page, 1)
        expect(await isThere(page)).toBe(false)
      })
    })

  test("out of the corner, the middle or the other corner of the edge at its trigger", async ({ open }) => {
    for (const [side, align, dir, origin] of [
      ["bottom", "center", "ltr", [0.5, 0]],
      ["bottom", "end", "ltr", [1, 0]],
      ["top", "end", "ltr", [1, 1]],
      ["right", "center", "ltr", [0, 0.5]],
      ["left", "end", "ltr", [1, 1]],
      ["bottom", "start", "rtl", [1, 0]],
      ["bottom", "end", "rtl", [0, 0]],
    ] as const)
      await open("a-popover", { window: WINDOW, with: { side, align, dir, left: 250 } }, async (page) => {
        await press(page, "control")
        expect((await drawnNow(page)).origin, `${side} ${align} ${dir}`).toEqual(origin)
      })
  })

  test("upwards when it had to go above its trigger", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { side: "bottom", top: 340 } }, async (page) => {
      await press(page, "control")
      expectAt(await drawnNow(page), opens, 0, "top")
      await wait(page, 50)
      expectAt(await drawnNow(page), opens, 50, "top")
      await expect.poll(async () => (await placeOf(page)).side).toBe("top")
      await settle(page)
      await key(page, "Escape")
      await wait(page, 50)
      expectAt(await drawnNow(page), closes, 50, "top")
    })
  })

  test("on from where it is when it opens again on its way out", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true } }, async (page) => {
      await set(page, { open: false })
      await wait(page, 30)
      const half = await drawnNow(page)
      expect(half.opacity).toBeGreaterThan(0.01)
      expect(half.opacity).toBeLessThan(0.99)
      expect(half.scale).toBeLessThan(1)
      await set(page, { open: true })
      expect(await drawnNow(page)).toEqual(half)
      await wait(page, 16)
      const next = await drawnNow(page)
      expect(next.opacity).toBeCloseTo(at({ ...opens.opacity, from: half.opacity }, 16), 3)
      expect(next.scale).toBeCloseTo(at({ ...opens.scale, from: half.scale }, 16), 3)
      await wait(page, 184)
      expect(await drawnNow(page)).toMatchObject({ opacity: 1, scale: 1, x: 0, y: 0 })
      await expect(page.locator("[data-part=panel]")).toHaveCount(1)
    })
  })

  test("back from where it is when it closes on its way in", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await press(page, "control")
      await wait(page, 30)
      const half = await drawnNow(page)
      await set(page, { open: false })
      expect(await drawnNow(page)).toEqual(half)
      await wait(page, 119)
      expect(await isThere(page)).toBe(true)
      await wait(page, 1)
      expect(await isThere(page)).toBe(false)
    })
  })

  test("not at all when it is open from the start", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true } }, async (page) => {
      expect(await drawnNow(page)).toMatchObject({ opacity: 1, scale: 1, x: 0, y: 0 })
      expect(await focusedPart(page)).toBe("BODY")
    })
  })

  test("only by its opacity under reduced motion, also when that is turned on on its way", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await press(page, "control")
      await wait(page, 32)
      expect((await drawnNow(page)).scale).toBeLessThan(1)
      await page.emulateMedia({ reducedMotion: "reduce" })
      await wait(page, 16)
      const now = await drawnNow(page)
      expect(now).toMatchObject({ scale: 1, x: 0, y: 0 })
      expect(now.opacity).toBeCloseTo(at(opens.opacity, 48), 3)
      expect(now.opacity).toBeLessThan(1)
      await settle(page)
      await key(page, "Escape")
      await wait(page, 60)
      expect((await drawnNow(page)).opacity).toBeCloseTo(at(closes.opacity, 60), 3)
    })
  })

  test("without taking a press or a key, or being announced, while it leaves", async ({
    open,
    browserName,
  }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await press(page, "control")
      await settle(page)
      const { x, y } = await middleOf(page, "first")
      // The trigger and the panel have one name.
      if (browserName === "chromium") expect(await timesHeard(page, "Settings")).toBe(2)
      await key(page, "Escape")
      expect(await isThere(page)).toBe(true)
      if (browserName === "chromium") expect(await timesHeard(page, "Settings")).toBe(1)
      expect(await page.evaluate(() => stage.partCalled("panel")!.closest("[inert]") !== null)).toBe(true)
      await page.mouse.click(x, y)
      await draw(page)
      expect(await isThere(page)).toBe(true)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
      await key(page, "Tab")
      expect(await focusedPart(page)).not.toBe("first")
    })
  })
})

test.describe("one press and one key close one panel", () => {
  const opened = async (page: Page, by: "a press" | "a key" = "a press") => {
    if (by === "a press") await press(page, "control")
    else {
      await page.locator("[data-part=control]").focus()
      await key(page, "Enter")
    }
    await settle(page)
    expect(await events(page)).toEqual([["onPress", true]])
  }

  test("a press on another control closes it, presses that and leaves the focus there", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await opened(page)
      await press(page, "other")
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
        ["onOther", "before"],
      ])
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).toBe("other")
    })
  })

  test("a press on nothing closes it when the button goes down, and the trigger has the focus", async ({
    open,
  }) => {
    for (const by of ["a press", "a key"] as const)
      await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
        await opened(page, by)
        await page.mouse.move(560, 380)
        await page.mouse.down()
        await draw(page)
        expect(await events(page)).toEqual([
          ["onPress", true],
          ["onPress", false],
        ])
        await page.mouse.up()
        await settle(page)
        expect(await focusedPart(page), by).toBe("control")
        // Nothing of it stays behind: another press takes the focus away as on any page.
        await page.mouse.click(560, 380)
        await settle(page)
        expect(await focusedPart(page)).toBe("BODY")
      })
  })

  test("a control of the application that cannot have the focus is pressed all the same", async ({
    open,
    browserName,
  }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await opened(page)
      await press(page, "plain")
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
        ["onOther", "plain"],
      ])
      // Safari gives a button of HTML no focus on a click.
      expect(await focusedPart(page)).toBe(browserName === "webkit" ? "control" : "plain")
    })
  })

  test("a press on the trigger closes it and does not open it again", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await opened(page)
      await press(page, "control")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
      expect(await focusedPart(page)).toBe("control")
    })
  })

  test("a press beside a low trigger, in its press area, closes the panel and does not open it again", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: { isLow: true } }, async (page) => {
      const { left, right, top, height } = await boxOf(page, "control")
      expect(height).toBe(12)
      const beside = async () => {
        await page.mouse.click((left + right) / 2, top - 4)
        await settle(page)
        return await isThere(page)
      }
      expect(await beside()).toBe(true)
      expect(await beside()).toBe(false)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
    })
  })

  test("a press that began in the panel presses nothing once that leaves", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await opened(page)
      const { x, y } = await middleOf(page, "first")
      await page.mouse.move(x, y)
      await page.mouse.down()
      await draw(page)
      await key(page, "Escape")
      expect(await isThere(page)).toBe(true)
      await page.mouse.up()
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).toBe("control")
    })
  })

  test("a press inside it closes nothing", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await opened(page)
      await press(page, "first")
      const { left, top } = await boxOf(page, "panel")
      await page.mouse.click(left + 6, top + 40)
      await settle(page)
      expect(await isThere(page)).toBe(true)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onOther", "first"],
      ])
      expect(await focusedPart(page)).toBe("panel")
    })
  })

  test("of two panels only the topmost closes", async ({ open }) => {
    const both = async (page: Page) => {
      await press(page, "control")
      await settle(page)
      await press(page, "inner.control")
      await settle(page)
      expect(await isThere(page, "inner.panel")).toBe(true)
    }
    const start = [
      ["onPress", true],
      ["onPress", "inner true"],
    ]
    await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
      await both(page)
      // A press in the inner one is not outside of the outer one.
      await press(page, "inner.first")
      expect(await events(page)).toEqual(start)
      await key(page, "Escape")
      await settle(page)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([true, false])
      expect(await focusedPart(page)).toBe("inner.control")
      await key(page, "Escape")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).toBe("control")
      expect(await events(page)).toEqual([...start, ["onPress", "inner false"], ["onPress", false]])
    })
    await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
      await both(page)
      await page.mouse.click(560, 380)
      await settle(page)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([true, false])
      await page.mouse.click(560, 380)
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await events(page)).toEqual([...start, ["onPress", "inner false"], ["onPress", false]])
    })
  })

  test("the inner one of two lies in front, also when both are open from the start", async ({ open }) => {
    const given = { open: true, inside: "popover", innerOpen: true, left: 100 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      // Something of the outer one stands where the inner one lies.
      await set(page, { width: 280 })
      const { x, y } = await middleOf(page, "inner.panel")
      const inFront = await page.evaluate(
        ([x, y]) => stage.partCalled("inner.panel")!.contains(document.elementFromPoint(x, y)),
        [x, y] as const,
      )
      expect(inFront).toBe(true)
      expect((await boxOf(page, "panel")).right).toBeGreaterThan(x)
      await key(page, "Escape")
      await settle(page)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([true, false])
    })
  })

  test("the inner one takes nothing more once the application has closed the outer one", async ({
    open,
    browserName,
  }) => {
    await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
      await press(page, "control")
      await settle(page)
      await press(page, "inner.control")
      await settle(page)
      const { x, y } = await middleOf(page, "inner.first")
      await set(page, { open: false })
      const gone = [
        ["onPress", true],
        ["onPress", "inner true"],
        ["onPress", "inner false"],
      ]
      expect(await events(page)).toEqual(gone)
      expect(await isThere(page, "inner.panel")).toBe(true)
      expect(await page.evaluate(() => stage.partCalled("inner.panel")!.closest("[inert]") !== null)).toBe(
        true,
      )
      if (browserName === "chromium") expect(await timesHeard(page, "Inner")).toBe(0)
      await key(page, "Escape")
      await page.mouse.click(x, y)
      await settle(page)
      expect(await events(page)).toEqual(gone)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([false, false])
    })
  })

  test("an outer panel that turns round on its way out comes back without the inner one", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
      await press(page, "control")
      await settle(page)
      await press(page, "inner.control")
      await settle(page)
      await set(page, { open: false })
      const told = [
        ["onPress", true],
        ["onPress", "inner true"],
        ["onPress", "inner false"],
      ]
      expect(await events(page)).toEqual(told)
      await wait(page, 40)
      await set(page, { open: true })
      await settle(page)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([true, false])
      expect(await events(page)).toEqual(told)
    })
  })

  test("a panel goes with the one in which its trigger stands, and tells it once", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
      await press(page, "control")
      await settle(page)
      await press(page, "inner.control")
      await settle(page)
      await set(page, { open: false })
      await wait(page, 40)
      const opacity = await page.evaluate(() => getComputedStyle(stage.partCalled("inner.panel")!).opacity)
      expect(Number(opacity)).toBeLessThan(1)
      await settle(page)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([false, false])
      expect((await events(page)).slice(2)).toEqual([["onPress", "inner false"]])
    })
  })
})

test.describe("a panel for a finger", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "only Chromium lets a test move a finger")

  test("closes when a tap ends, and not under one that scrolls the page", async ({ open }) => {
    const given = { page: 3000, top: 60 }
    await open("a-popover", { window: WINDOW, with: given, user: FINGER }, async (page) => {
      const { x, y } = await middleOf(page, "control")
      await page.touchscreen.tap(x, y)
      await settle(page)
      expect(await events(page)).toEqual([["onPress", true]])
      const one = await finger(page)
      await one.down({ x: 500, y: 350 })
      for (const y of [330, 300, 260, 220]) await one.move({ x: 500, y })
      await one.up()
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
      expect(await events(page)).toEqual([["onPress", true]])
      await page.touchscreen.tap(500, 350)
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
      expect(await focusedPart(page)).toBe("control")
    })
  })

  test("closes only what was on top when the finger went down", async ({ open }) => {
    const outside = { x: 560, y: 380 }
    // Another panel opens while the finger is down.
    await open(
      "two-panels",
      { window: WINDOW, with: { first: true, kind: "panel" }, user: FINGER },
      async (page) => {
        const one = await finger(page)
        await one.down({ x: 20, y: 20 })
        await set(page, { second: true })
        await one.up()
        await settle(page)
        expect(await events(page)).toEqual([])
      },
    )
    // Escape closes the inner one, and the finger must not close the outer one after it.
    await open("a-popover", { window: WINDOW, with: { inside: "popover" }, user: FINGER }, async (page) => {
      for (const part of ["control", "inner.control"]) {
        const { x, y } = await middleOf(page, part)
        await page.touchscreen.tap(x, y)
        await settle(page)
      }
      const one = await finger(page)
      await one.down(outside)
      await key(page, "Escape")
      await one.up()
      await settle(page)
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([true, false])
      expect((await events(page)).slice(2)).toEqual([["onPress", "inner false"]])
    })
    // Escape closes the only one.
    await open("a-popover", { window: WINDOW, with: {}, user: FINGER }, async (page) => {
      const { x, y } = await middleOf(page, "control")
      await page.touchscreen.tap(x, y)
      await settle(page)
      const one = await finger(page)
      await one.down(outside)
      await key(page, "Escape")
      await one.up()
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
    })
  })

  test("closes once under two fingers, and not when the second one alone is outside", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {}, user: FINGER }, async (page) => {
      const { x, y } = await middleOf(page, "control")
      await page.touchscreen.tap(x, y)
      await settle(page)
      const { left, top } = await boxOf(page, "panel")
      const inside = { x: left + 40, y: top + 70, id: 1 }
      const outside = { x: 560, y: 380, id: 2 }
      const session = await page.context().newCDPSession(page)
      const send = async (
        type: "touchStart" | "touchEnd",
        touchPoints: { x: number; y: number; id: number }[],
      ) => {
        await session.send("Input.dispatchTouchEvent", { type, touchPoints })
        await draw(page)
      }
      await send("touchStart", [inside])
      await send("touchStart", [inside, outside])
      await send("touchEnd", [inside])
      await send("touchEnd", [])
      await settle(page)
      expect(await events(page)).toEqual([["onPress", true]])
      const other = { x: 500, y: 380, id: 1 }
      await send("touchStart", [other])
      await send("touchStart", [other, outside])
      await send("touchEnd", [outside])
      await send("touchEnd", [])
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
    })
  })

  test("presses the control that it taps outside", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {}, user: FINGER }, async (page) => {
      const tap = async (part: string) => {
        const { x, y } = await middleOf(page, part)
        await page.touchscreen.tap(x, y)
        await settle(page)
      }
      await tap("control")
      await tap("other")
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
        ["onOther", "before"],
      ])
      expect(await focusedPart(page)).toBe("other")
    })
  })
})

test.describe("the focus", () => {
  const byKey = async (page: Page) => {
    await page.locator("[data-part=control]").focus()
    await key(page, "Enter")
    await settle(page)
  }

  test("goes into the panel, with its line only when a key has opened it", async ({ open }) => {
    for (const by of ["a press", "a key"] as const)
      await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
        if (by === "a key") await byKey(page)
        else await press(page, "control")
        await settle(page)
        expect(await focusedPart(page)).toBe("first")
        const line = await lineAround(page, await boxOf(page, "first"))
        expect(line, by).toEqual(
          by === "a key" ? wholeLine : { above: false, below: false, before: false, behind: false },
        )
        await key(page, "Escape")
        await settle(page)
        expect(await focusedPart(page)).toBe("control")
      })
  })

  test("goes to a panel without a control, which shows no line", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { inside: "text" } }, async (page) => {
      await byKey(page)
      expect(await focusedPart(page)).toBe("panel")
      const outline = await page.evaluate(() => getComputedStyle(stage.partCalled("panel")!).outlineStyle)
      expect(outline).toBe("none")
      await key(page, "Tab")
      await settle(page)
      expect(await focusedPart(page)).toBe("after")
      expect(await isThere(page)).toBe(false)
    })
  })

  test("goes on after the trigger with Tab past the last control", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await byKey(page)
      await key(page, "Tab")
      expect(await focusedPart(page)).toBe("second")
      expect(await events(page)).toEqual([["onPress", true]])
      await key(page, "Tab")
      expect(await focusedPart(page)).toBe("after")
      await settle(page)
      expect(await focusedPart(page)).toBe("after")
      expect(await isThere(page)).toBe(false)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
    })
  })

  test("goes to the trigger with Shift and Tab before the first control", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await byKey(page)
      await key(page, "Shift+Tab")
      expect(await focusedPart(page)).toBe("control")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
    })
  })

  test("closes the panel with Tab also where nothing follows", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { isLast: true, inside: "text" } }, async (page) => {
      await byKey(page)
      await key(page, "Tab")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).not.toBe("panel")
    })
  })

  test("returns to the trigger when the application closes the panel, which tells nothing", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await press(page, "control")
      await settle(page)
      await press(page, "second")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).toBe("control")
      expect(await events(page)).toEqual([["onPress", true]])
    })
  })

  test("goes to a first control far down in the panel, which scrolls to it, and the page does not", async ({
    open,
  }) => {
    const given = { height: 1200, before: 700, page: 3000 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      await page.evaluate(() => window.scrollTo(0, 60))
      await draw(page)
      await byKey(page)
      expect(await focusedPart(page)).toBe("first")
      const [panel, first] = [await boxOf(page, "panel"), await boxOf(page, "first")]
      // With the room of its line around it.
      expect(first.top).toBeGreaterThanOrEqual(panel.top + 4)
      expect(first.bottom).toBeLessThanOrEqual(panel.bottom - 4)
      expect(await page.evaluate(() => scrollY)).toBe(60)
    })
  })

  test("in a control of the panel leaves the keys that scroll to the panel", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { height: 1200, page: 3000 } }, async (page) => {
      await byKey(page)
      expect(await focusedPart(page)).toBe("first")
      const scrolled = () => page.evaluate(() => stage.partCalled("panel")!.scrollTop)
      for (const [name, isOn] of [
        ["ArrowDown", true],
        ["PageDown", true],
        ["End", true],
        ["ArrowUp", false],
        ["PageUp", false],
        ["Home", false],
      ] as const) {
        const before = await scrolled()
        await page.keyboard.press(name)
        // The browser scrolls smoothly, in its own time.
        await expect
          .poll(async () => Math.sign((await scrolled()) - before), { message: name })
          .toBe(isOn ? 1 : -1)
        let last = NaN
        await expect
          .poll(async () => last === (last = await scrolled()), { message: `${name} rests` })
          .toBe(true)
      }
      expect(await page.evaluate(() => scrollY)).toBe(0)
      expect(await focusedPart(page)).toBe("first")
    })
  })

  test("goes on in the order of the page when the trigger was disabled meanwhile", async ({ open }) => {
    for (const [name, part] of [
      ["Tab", "after"],
      // The trigger cannot have it, and this stands before it.
      ["Shift+Tab", "plain"],
    ] as const)
      await open("a-popover", { window: WINDOW, with: { inside: "text", before: 1 } }, async (page) => {
        await byKey(page)
        await set(page, { disabled: true })
        await settle(page)
        expect(await focusedPart(page)).toBe("panel")
        await key(page, name)
        await settle(page)
        expect(await isThere(page)).toBe(false)
        expect(await focusedPart(page), name).toBe(part)
        expect(await events(page)).toEqual([
          ["onPress", true],
          ["onPress", false],
        ])
      })
  })

  test("stays where the user has put it outside, also when Escape closes the panel", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true } }, async (page) => {
      await page.locator("[data-part=after]").focus()
      await key(page, "Escape")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).toBe("after")
    })
  })

  test("stays in the panel when what had it goes", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await byKey(page)
      await set(page, { inside: "text" })
      await settle(page)
      expect(await focusedPart(page)).toBe("panel")
      expect(await isThere(page)).toBe(true)
    })
  })

  test("is left to the application when the trigger goes, and the panel closes and says so once", async ({
    open,
  }) => {
    for (const trigger of ["gone", "hidden"])
      await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
        await byKey(page)
        await set(page, { trigger })
        await draw(page)
        await settle(page)
        expect(await isThere(page), trigger).toBe(false)
        expect(await events(page)).toEqual([
          ["onPress", true],
          ["onPress", false],
        ])
        expect(await focusedPart(page)).toBe("BODY")
      })
  })

  test("goes to the new trigger when the application has put another one in its place", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await byKey(page)
      await set(page, { trigger: "another" })
      await settle(page)
      expect(await isThere(page)).toBe(true)
      await key(page, "Escape")
      await settle(page)
      expect(await focusedPart(page)).toBe("control")
    })
  })
})

test.describe("a panel stands apart from its trigger", () => {
  test("it keeps by itself whether it is open when the application does not", async ({ open }) => {
    for (const start of [undefined, false, true])
      await open("popover-on-its-own", { with: start === undefined ? {} : { start } }, async (page) => {
        const first = start ?? false
        expect(await isThere(page), `${start} at the start`).toBe(first)
        for (const wanted of [!first, first, !first]) {
          await press(page, "control")
          await settle(page)
          expect(await isThere(page), `from ${start} to ${wanted}`).toBe(wanted)
        }
        expect(await events(page)).toEqual([!first, first, !first].map((value) => ["onPress", value]))
      })
  })

  test("an application may keep it closed, and hears that the user wants it open", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { refuses: true } }, async (page) => {
      await press(page, "control")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await events(page)).toEqual([["onPress", true]])
      expect(await focusedPart(page)).toBe("control")
    })
  })

  test("a disabled trigger opens nothing", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { disabled: true } }, async (page) => {
      await press(page, "control")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await events(page)).toEqual([])
    })
  })

  test("it changes its colours at once with the mode and the accent, and stays open", async ({ open }) => {
    await open("popover-in-a-field", {}, async (page) => {
      const fillOf = (part: string) =>
        page.evaluate((part) => getComputedStyle(stage.partCalled(part)!).backgroundColor, part)
      const [panel, button] = [await fillOf("panel"), await fillOf("first")]
      await set(page, { primary: "#0285f7" })
      expect(await fillOf("first")).not.toBe(button)
      expect(await fillOf("panel")).toBe(panel)
      await set(page, { mode: "dark" })
      expect(await fillOf("panel")).not.toBe(panel)
      expect(await isThere(page)).toBe(true)
      expect(await drawnNow(page)).toMatchObject({ opacity: 1, scale: 1 })
      expect(await events(page)).toEqual([])
    })
  })

  test("a Field around it means the trigger, and nothing in the panel", async ({ open }) => {
    await open("popover-in-a-field", { with: { disabled: true } }, async (page) => {
      const given = (part: string) =>
        page.evaluate((part) => {
          const element = stage.partCalled(part)!
          return ["disabled", "aria-describedby", "aria-expanded", "aria-haspopup"].map((name) =>
            element.getAttribute(name),
          )
        }, part)
      expect(await given("control")).toEqual(["", "the-error", "true", "dialog"])
      expect(await given("first")).toEqual([null, null, null, null])
      expect(await given("switch")).toEqual([null, null, null, null])
      // A press in the panel is none of the trigger.
      await press(page, "first")
      await settle(page)
      expect(await isThere(page)).toBe(true)
    })
  })

  test("its trigger ends with an ellipsis where a parent is too narrow, as it would alone", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: { open: true } }, async (page) => {
      const { width } = await boxOf(page, "control")
      await page.evaluate(() => (document.querySelector<HTMLElement>(".place")!.style.width = "60px"))
      await draw(page)
      expect(width).toBeGreaterThan(80)
      expect((await boxOf(page, "control")).width).toBe(60)
      const label = page.locator("[data-part=control] [data-part=label]")
      expect(await label.evaluate((one) => one.scrollWidth > one.clientWidth)).toBe(true)
      await expectInPlace(page, "bottom")
    })
  })

  test("nothing on the page lies over it, nor cuts it off, also after it was moved there", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, top: 100, area: 260 } }, async (page) => {
      const isInFront = () =>
        page.evaluate(() => {
          const { left, top, right, bottom } = stage.partCalled("panel")!.getBoundingClientRect()
          const there = document.elementFromPoint((left + right) / 2, bottom - 8)
          return top < bottom && stage.partCalled("panel")!.contains(there)
        })
      await page.evaluate(() => {
        const over = document.createElement("div")
        over.style.cssText = "position: fixed; inset: 0; z-index: 9999; background: white"
        document.body.append(over)
      })
      expect(await isInFront()).toBe(true)
      await page.evaluate(() => {
        const place = document.querySelector(".place")!
        place.parentElement!.append(place)
      })
      await expect.poll(isInFront).toBe(true)
      await draw(page)
      await expectInPlace(page, "bottom")
    })
  })
})

test.describe("the base of all panels", () => {
  const inFront = (page: Page) =>
    page.evaluate(() =>
      document.elementFromPoint(300, 105)?.closest("[data-part]")?.getAttribute("data-part"),
    )

  test("lies in the order of the kinds, whatever has opened last, and keeps the focus where it is", async ({
    open,
  }) => {
    for (const [kind, part, hears] of [
      ["dialog", "control", "first"],
      ["panel", "label", "second"],
      ["tooltip", "label", "second"],
    ] as const)
      await open("two-panels", { window: WINDOW, with: { first: true, kind } }, async (page) => {
        await page.locator("[data-part=other]").focus()
        await set(page, { second: true })
        await settle(page)
        expect(await inFront(page), kind).toBe(part)
        expect(await focusedPart(page), kind).toBe("other")
        await key(page, "Escape")
        expect(await events(page)).toEqual([["onPress", `${hears} escape`]])
      })
  })

  test("takes no focus and hears nothing of Tab unless its owner wants it", async ({ open }) => {
    await open("two-panels", { window: WINDOW, with: {} }, async (page) => {
      await set(page, { first: true })
      await settle(page)
      expect(await focusedPart(page)).toBe("BODY")
      await page.locator("[data-part=other]").focus()
      await key(page, "Tab")
      expect(await focusedPart(page)).not.toBe("other")
      expect(await events(page)).toEqual([])
      const role = await page.evaluate(() => stage.partCalled("control")!.closest("[role]"))
      expect(role).toBe(null)
    })
  })
})

test.describe("a page from a server", () => {
  const apartIn = async (page: Page, side: Side) => {
    const panel = (await page.locator(`#${side} [data-part=panel]`).boundingBox())!
    const trigger = (await page.locator(`#${side} [data-part=trigger]`).boundingBox())!
    return {
      top: trigger.y - panel.y - panel.height,
      right: panel.x - trigger.x - trigger.width,
      bottom: panel.y - trigger.y - trigger.height,
      left: trigger.x - panel.x - panel.width,
    }[side]
  }

  test("shows an open panel in its place before a script runs", async ({ fromServer }) => {
    const { page } = await fromServer("popovers", { javaScriptEnabled: false })
    for (const side of SIDES) {
      const apart = await apartIn(page, side)
      expect(near(apart, APART), `${side}: ${apart}`).toBe(true)
      expect(await page.locator(`#${side}`).getByRole("button", { name: "Reset" }).isVisible()).toBe(true)
    }
  })

  test("keeps what the user has in the panel when the scripts come", async ({ fromServer }) => {
    const { page, wake } = await fromServer("popovers")
    const reset = page.locator("#bottom").getByRole("button", { name: "Reset" })
    await reset.focus()
    await wake()
    await expect(page.locator("[popover=manual] [data-part=panel]")).toHaveCount(4)
    await expect(reset).toBeFocused()
    for (const side of SIDES) expect(near(await apartIn(page, side), APART), side).toBe(true)
  })
})

onGallery("the live page starts with every panel closed, and each opens", async ({ page, gallery }) => {
  await page.goto(`${gallery}/popover`)
  const first = page.locator("[data-example=bottom]")
  const second = page.locator("[data-example=top]")
  await expect(first.getByRole("button", { name: "Settings" })).toHaveAttribute("data-listens", "")
  await expect(page.locator("[data-example]")).toHaveCount(10)
  await expect(page.locator("[data-part=panel]")).toHaveCount(0)
  for (const example of [first, second]) {
    await example.getByRole("button", { name: "Settings" }).click()
    await expect(page.locator("[data-part=panel]")).toHaveCount(1)
    await expect(example.locator("[data-part=panel]")).toHaveCount(1)
  }
})

onGallery("a Popover that nothing can open is told in development builds", async ({ page, gallery }) => {
  const told: string[] = []
  page.on("console", (line) => line.type() === "warning" && told.push(line.text()))
  await page.route("**/trial", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
  )
  await page.goto(`${gallery}/trial`)
  await page.evaluate((path) => import(path), "/tests/controls/popovers-in-development.ts")
  await expect(page.getByRole("button")).toHaveCount(1)
  expect(told.sort()).toEqual([
    'pickman: Popover "A text": nothing in its <PopoverTrigger> opens it. Put a Button of the kit there.',
    'pickman: Popover "Alone": it has no <PopoverTrigger>, so it stands beside nothing.',
  ])
})
