// What every control shares: the press, the focus line and the press area.
// It runs in three browsers, because each has its own way with the focus and with a press.

import type { Locator, Page } from "@playwright/test"

import { decode } from "../../../tools/pictures/png"
import { openBundle } from "./runner/bundle"
import { errorsOf } from "./runner/runner"
import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  FINGER,
  middleOf,
  mouseTo,
  set,
  settle,
  statesOf,
  test,
  type Box,
} from "./controls/controls"
import type { Waking } from "./controls/wake"

const items = [
  { value: "quick", label: "Quick" },
  { value: "deep", label: "Deep" },
]

type Control = {
  name: string
  /** The part that takes the focus. */
  part: string
  options: { [option: string]: unknown }
  /** The event of a press. */
  pressed: unknown[]
  radius: number
  /** What the focus line stands around, where that is only drawn in the part. */
  drawn?: string
  /** A control that no option disables as a whole. */
  isAlwaysOn?: true
}

const CONTROLS: Control[] = [
  { name: "Button", part: "control", options: { label: "Save changes" }, pressed: ["onPress"], radius: 20 },
  {
    name: "Switch",
    part: "track",
    options: { label: "Reduce motion" },
    pressed: ["onCheckedChange", true],
    radius: 14,
  },
  {
    name: "Toggle",
    part: "control",
    options: { label: "Bold" },
    pressed: ["onPressedChange", true],
    radius: 20,
  },
  {
    name: "ToggleGroup",
    part: "item/quick",
    options: { label: "Thinking", items },
    pressed: ["onValueChange", "quick"],
    radius: 16,
  },
  {
    name: "Tabs",
    part: "tab/quick",
    // Nothing is chosen, so that a press chooses something.
    options: { label: "Thinking", items, value: "none" },
    pressed: ["onValueChange", "quick"],
    radius: 16,
    isAlwaysOn: true,
  },
  {
    name: "Checkbox",
    part: "square",
    options: { label: "Read files" },
    pressed: ["onCheckedChange", true],
    radius: 6,
    drawn: ".pm-checkbox-square",
  },
  {
    name: "RadioGroup",
    part: "ring/quick",
    options: { label: "Thinking", items },
    pressed: ["onValueChange", "quick"],
    radius: 10,
    drawn: ".pm-radio-group-ring",
  },
]

const focusedPart = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-part") ?? null)

type Down = { down: PointerEvent }

/** Keeps the last press for the page, because each browser has a number of its own for the mouse. */
const keepDown = (page: Page) =>
  page.evaluate(() =>
    window.addEventListener("pointerdown", (down) => Object.assign(window, { down }), { capture: true }),
  )

for (const { name, part, options, pressed, radius, drawn, isAlwaysOn } of CONTROLS) {
  const selector = `[data-part="${part}"]`
  /** The computed values of what the focus line stands around. */
  const lineOf = (page: Page, ...names: string[]) =>
    page
      .locator(drawn ?? selector)
      .first()
      .evaluate((element, names) => {
        const style = getComputedStyle(element)
        return names.map((name) => style.getPropertyValue(name))
      }, names)

  test.describe(`a ${name}`, () => {
    test("is reached with Tab, and shows a focus line 2 wide and 2 outside its edge", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        await page.keyboard.press("Tab")
        await settle(page)
        expect(await focusedPart(page)).toBe(part)
        expect(await statesOf(page, part)).toEqual(["focus"])
        const line = ["outline-style", "outline-width", "outline-offset", "outline-color"]
        expect(await lineOf(page, ...line)).toEqual(["solid", "2px", "2px", await colorOf(page, "ring")])
        // The line has the radius of the part and 4 more: on the pill of a control, it is a pill too.
        const seen = await lineAround(page, await boxOf(page, part))
        expect(seen.middle).toBeCloseTo(1, 1)
        expect(seen.corner(radius + 4)).toBeGreaterThan(0.7)
        expect(seen.corner(radius)).toBeLessThan(0.5)
      })
    })

    test("gets the focus from a click, without the line", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        const { x, y } = await middleOf(page, part)
        await page.mouse.click(x, y)
        await draw(page)
        // Safari alone gives a button no focus for a click, so the kit asks for it.
        expect(await focusedPart(page)).toBe(part)
        expect(await statesOf(page, part)).not.toContain("focus")
        expect(await lineOf(page, "outline-style")).toEqual(["none"])
        expect(await events(page)).toEqual([pressed])
      })
    })

    test("loses the line with a click, and has none when the user comes back to the window", async ({
      open,
    }) => {
      await open(name, { with: options }, async (page) => {
        /** The user goes to another window and comes back: the element stays the active one. */
        const leaveAndReturn = async () => {
          await page.evaluate(() => {
            const element = document.activeElement!
            element.dispatchEvent(new FocusEvent("blur"))
            element.dispatchEvent(new FocusEvent("focus"))
          })
          await draw(page)
        }
        await page.keyboard.press("Tab")
        await leaveAndReturn()
        expect(await statesOf(page, part)).toEqual(["focus"])
        const { x, y } = await middleOf(page, part)
        await page.mouse.click(x, y)
        await draw(page)
        expect(await statesOf(page, part)).not.toContain("focus")
        await page.keyboard.press("Alt")
        await leaveAndReturn()
        expect(await statesOf(page, part)).not.toContain("focus")
        expect(await focusedPart(page)).toBe(part)
      })
    })

    test("shows the line where a script puts the focus after a key, and none after a click", async ({
      open,
    }) => {
      await open(name, { with: options }, async (page) => {
        await page.evaluate((selector) => {
          const other = document.createElement("button")
          other.textContent = "Close"
          other.id = "other"
          other.tabIndex = 0
          other.onclick = () => document.querySelector<HTMLElement>(selector)!.focus()
          document.body.append(other)
        }, selector)
        await page.locator("#other").click()
        await draw(page)
        expect(await focusedPart(page)).toBe(part)
        expect(await statesOf(page, part)).toEqual([])
        await page.keyboard.press("Tab")
        await page.keyboard.press("Enter")
        await draw(page)
        expect(await focusedPart(page)).toBe(part)
        expect(await statesOf(page, part)).toEqual(["focus"])
      })
    })

    test("is not pressed by a mouse that leaves before it lets go, and is by one that comes back", async ({
      open,
    }) => {
      await open(name, { with: options }, async (page) => {
        const middle = await middleOf(page, part)
        const outside = { x: middle.x, y: middle.y + 60 }
        await mouseTo(page, middle)
        await page.mouse.down()
        await draw(page)
        expect(await statesOf(page, part)).toEqual(["hover", "pressed"])
        await mouseTo(page, outside)
        expect(await statesOf(page, part)).toEqual([])
        await page.mouse.up()
        await mouseTo(page, middle)
        expect(await statesOf(page, part)).toEqual(["hover"])
        expect(await events(page)).toEqual([])

        await page.mouse.down()
        await mouseTo(page, outside)
        await mouseTo(page, middle)
        expect(await statesOf(page, part)).toEqual(["hover", "pressed"])
        await page.mouse.up()
        await draw(page)
        expect(await events(page)).toEqual([pressed])
        expect(await statesOf(page, part)).toEqual(["hover"])
      })
    })

    test("does not look pressed when a mouse comes back that has let go where no page saw it", async ({
      open,
    }) => {
      await open(name, { with: options }, async (page) => {
        const middle = await middleOf(page, part)
        await keepDown(page)
        await mouseTo(page, middle)
        await page.mouse.down()
        await mouseTo(page, { x: middle.x, y: middle.y + 60 })
        // The menu of the system, or another window, has heard that it let go.
        await page.evaluate((part) => {
          const { pointerId } = (window as never as Down).down
          const back = new PointerEvent("pointerenter", { pointerId, pointerType: "mouse", buttons: 0 })
          document.querySelector(`[data-part="${part}"]`)!.dispatchEvent(back)
        }, part)
        await draw(page)
        expect(await statesOf(page, part)).toEqual(["hover"])
        await page.mouse.up()
      })
    })

    test("does not look pressed any more when something else takes the pointer over", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        await keepDown(page)
        await mouseTo(page, await middleOf(page, part))
        await page.mouse.down()
        await draw(page)
        expect(await statesOf(page, part)).toEqual(["hover", "pressed"])
        // As when the browser begins to drag a link.
        await page.evaluate((part) => {
          const { pointerId } = (window as never as Down).down
          const taken = new PointerEvent("pointercancel", { pointerId, bubbles: true })
          document.querySelector(`[data-part="${part}"]`)!.dispatchEvent(taken)
        }, part)
        await draw(page)
        expect(await statesOf(page, part)).toEqual(["hover"])
        await page.mouse.up()
      })
    })

    if (!isAlwaysOn)
      test("does not look pressed when it is back after it was disabled while one held it", async ({
        open,
      }) => {
        await open(name, { with: options }, async (page) => {
          await mouseTo(page, await middleOf(page, part))
          await page.mouse.down()
          await set(page, { disabled: true })
          await page.mouse.up()
          await set(page, { disabled: false })
          expect(await statesOf(page, part)).toEqual(["hover"])
          expect(await events(page)).toEqual([])
        })
      })

    test("is pressed at its very edge, although it shrinks", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        const { left, top, height } = await boxOf(page, part)
        await mouseTo(page, { x: left + 1, y: top + height / 2 })
        await page.mouse.down()
        await settle(page)
        await page.mouse.move(left + 0.5, top + height / 2)
        await draw(page)
        expect(await statesOf(page, part)).toEqual(["hover", "pressed"])
        await page.mouse.up()
        expect(await events(page)).toEqual([pressed])
      })
    })

    test("is pressed by no key with Ctrl, Alt or Meta, and keeps the focus on Escape", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        await page.keyboard.press("Tab")
        const heard: string[] = []
        type Hear = { hear: (key: string) => void }
        await page.exposeFunction("hear", (key: string) => void heard.push(key))
        await page.evaluate(() =>
          window.addEventListener("keydown", ({ key }) => (window as never as Hear).hear(key)),
        )
        for (const modifier of ["Control", "Alt", "Meta"])
          for (const key of ["Space", "Enter"]) {
            await page.keyboard.down(modifier)
            await page.keyboard.press(key)
            await page.keyboard.up(modifier)
          }
        await page.keyboard.press("Escape")
        expect(await events(page)).toEqual([])
        expect(await focusedPart(page)).toBe(part)
        // An application may have a use for these keys.
        expect(heard.filter((key) => key === " " || key === "Enter")).toHaveLength(6)
        await page.keyboard.press("Space")
        expect(await events(page)).toEqual([pressed])
      })
    })

    test("keeps its press when the application listens to the same events", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        // What an application writes as an attribute goes to the same element.
        const { x, y } = await middleOf(page, part)
        await page.evaluate((part) => {
          const element = document.querySelector<HTMLElement>(`[data-part="${part}"]`)!
          element.onclick = () => element.setAttribute("title", "clicked")
        }, part)
        await page.mouse.click(x, y)
        expect(await events(page)).toEqual([pressed])
        expect(await page.locator(`[data-part="${part}"]`).getAttribute("title")).toBe("clicked")
      })
    })

    test("is gone in the middle of a press without a fault", async ({ open }) => {
      await open(name, { with: options }, async (page) => {
        await mouseTo(page, await middleOf(page, part))
        await page.mouse.down()
        await draw(page)
        const left = await page.evaluate(() => (window as never as { stage: Closing }).stage.close())
        await page.mouse.up()
        expect(left).toEqual({ timers: false, frames: false })
        expect(await errorsOf(page)).toEqual([])
      })
    })
  })
}

type Closing = { close: () => Promise<unknown> }

/** How much of the focus line one sees: 1 where it lies, 0 where the page is, and less at its edges. */
async function lineAround(page: Page, box: Box) {
  const clip = { x: box.left - 8, y: box.top - 8, width: box.width + 16, height: box.height + 16 }
  const { width, data } = decode(await page.screenshot({ clip }))
  const red = async (token: string) => Number(/[0-9]+/.exec(await colorOf(page, token))![0])
  const [line, ground] = [await red("ring"), await red("background")]
  const at = (x: number, y: number) =>
    (ground - data[(Math.floor(y) * width + Math.floor(x)) * 4]!) / (ground - line)
  return {
    /** Above the middle of the part, in the middle of the line. */
    middle: at(8 + box.width / 2, 8 - 3),
    /** On the diagonal of a corner with this radius outside, in the middle of the line. */
    corner: (radius: number) => {
      const center = 8 - 4 + radius
      const way = (radius - 1) / Math.SQRT2
      return at(center - way, center - way)
    },
  }
}

test.describe("the press area of a control", () => {
  /** Points around the control, `out` px outside its edge. */
  const around = ({ left, top, right, bottom }: Box, out: number) => {
    const [x, y] = [(left + right) / 2, (top + bottom) / 2]
    return {
      above: { x, y: top - out },
      before: { x: left - out, y },
      behind: { x: right + out, y },
      below: { x, y: bottom + out },
    }
  }

  test("reaches 6 out of a control of 12 on every side, and no further", async ({ open }) => {
    await open("beside", { with: { beside: "nothing" } }, async (page) => {
      const box = await boxOf(page, "control")
      expect(box).toMatchObject({ width: 12, height: 12 })
      for (const at of Object.values(around(box, 5))) {
        await mouseTo(page, at)
        expect(await statesOf(page)).toEqual(["hover"])
        await page.mouse.down()
        await page.mouse.up()
      }
      expect(await events(page)).toHaveLength(4)
      for (const at of Object.values(around(box, 7))) await page.mouse.click(at.x, at.y)
      expect(await events(page)).toHaveLength(4)
    })
  })

  for (const beside of ["button", "link", "checkbox", "text"] as const)
    test(`takes no press from a ${beside} beside it`, async ({ open }) => {
      for (const kind of ["small", "button", "switch"] as const)
        await open("beside", { with: { kind, beside } }, async (page) => {
          const box = await boxOf(page, kind === "switch" ? "track" : "control")
          const expected: unknown[][] = []
          for (const [side, at] of Object.entries(around(box, 2))) {
            // From the control itself, as a mouse comes there.
            await mouseTo(page, { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 })
            await mouseTo(page, at)
            expect(await statesOf(page, kind === "switch" ? "track" : "control"), `${kind}, ${side}`).toEqual(
              [],
            )
            await page.mouse.down()
            await page.mouse.up()
            expected.push(["onOther", side])
          }
          expect(await events(page), kind).toEqual(expected)
          // It still answers itself.
          await page.mouse.click((box.left + box.right) / 2, (box.top + box.bottom) / 2)
          expect(await events(page), kind).toHaveLength(5)
        })
    })

  test("takes nothing that is dropped beside it", async ({ open }) => {
    await open("drop-zone", {}, async (page) => {
      const [file, zone] = [await middleOf(page, "label"), await boxOf(page, "other")]
      const target = { x: zone.left + 3, y: (zone.top + zone.bottom) / 2 }
      await page.mouse.move(file.x, file.y)
      await page.mouse.down()
      await page.mouse.move(file.x + 10, file.y)
      // While something is dragged, a browser sends an event again and again, also when the mouse rests.
      for (let moves = 0; moves < 4; moves++) await page.mouse.move(target.x, target.y)
      await page.mouse.up()
      expect(await events(page)).toEqual([["onOther", "dropped"]])
      // Afterwards it is pressed as before, by itself and above it, where nothing stands.
      const { left, right, top, bottom } = await boxOf(page, "control")
      await page.mouse.click((left + right) / 2, (top + bottom) / 2)
      await page.mouse.click((left + right) / 2, top - 5)
      expect(await events(page)).toEqual([["onOther", "dropped"], ["onPress"], ["onPress"]])
    })
  })

  test("is gone without a fault while the mouse is on what stands beside it", async ({ open }) => {
    await open("beside", { with: { beside: "button" } }, async (page) => {
      const { behind } = around(await boxOf(page, "control"), 2)
      await mouseTo(page, behind)
      await page.evaluate(() => (window as never as { stage: Closing }).stage.close())
      await page.mouse.move(5, 5)
      expect(await errorsOf(page)).toEqual([])
    })
  })

  test("takes no tap of a finger from what stands beside it", async ({ open }) => {
    for (const beside of ["button", "link", "checkbox"])
      await open("beside", { with: { beside }, user: FINGER }, async (page) => {
        const box = await boxOf(page, "control")
        // Nearer to the control, Chromium itself takes the finger for one on the control.
        for (const at of Object.values(around(box, 5))) {
          await page.touchscreen.tap(at.x, at.y)
          await draw(page)
          expect(await statesOf(page), beside).toEqual([])
        }
        const sides = ["above", "before", "behind", "below"]
        expect(await events(page), beside).toEqual(sides.map((side) => ["onOther", side]))
        await page.touchscreen.tap((box.left + box.right) / 2, (box.top + box.bottom) / 2)
        expect((await events(page)).at(-1), beside).toEqual(["onPress"])
      })
  })

  test("reaches out for a finger too", async ({ open }) => {
    await open("beside", { with: { beside: "nothing" }, user: FINGER }, async (page) => {
      for (const at of Object.values(around(await boxOf(page, "control"), 5)))
        await page.touchscreen.tap(at.x, at.y)
      expect(await events(page)).toHaveLength(4)
    })
  })
})

test.describe("the room that a parent gives a control", () => {
  /** What an application puts around it. Most of them stretch what stands in them. */
  const PARENTS = [
    "width: 200px",
    "width: 200px; height: 120px; display: flex",
    "width: 200px; display: flex; flex-direction: column",
    "width: 200px; height: 120px; display: grid",
    "width: 400px; height: 120px; display: grid; grid-template-columns: 1fr 1fr",
    "display: inline-block; max-width: 200px",
  ]

  async function sizesIn(page: Page, part: string) {
    const sizes: { width: number; height: number }[] = []
    for (const parent of PARENTS) {
      await page.evaluate(
        ([parent, part]) => {
          const control = document.querySelector(`[data-part="${part}"]`)!
          const around = document.createElement("div")
          around.style.cssText = parent
          control.before(around)
          around.append(control)
        },
        [parent, part] as const,
      )
      const { width, height } = await boxOf(page, part)
      sizes.push({ width, height })
      await page.evaluate((part) => {
        const around = document.querySelector(`[data-part="${part}"]`)!.parentElement!
        around.replaceWith(...around.children)
      }, part)
    }
    return sizes
  }

  const all = (size: { width: number; height: number }) => PARENTS.map(() => size)

  test("does not stretch it, and a Button is as wide as its content", async ({ open }) => {
    await open("Button", { with: { label: "Go" } }, async (page) => {
      const { width } = await boxOf(page, "control")
      expect(width).toBeLessThan(70)
      expect(await sizesIn(page, "control")).toEqual(all({ width, height: 40 }))
    })
    await open("Button", { with: { label: "Add", icon: "plus", size: "icon" } }, async (page) => {
      expect(await sizesIn(page, "control")).toEqual(all({ width: 40, height: 40 }))
    })
    await open("Switch", { with: { label: "Reduce motion" } }, async (page) => {
      expect(await sizesIn(page, "track")).toEqual(all({ width: 48, height: 28 }))
    })
  })

  test("is all that a Button takes when its label is longer", async ({ open }) => {
    const label = "Save changes and run the tests of every project on this device"
    await open("Button", { with: { label, icon: "plus" } }, async (page) => {
      expect(await sizesIn(page, "control")).toEqual(all({ width: 200, height: 40 }))
    })
  })
})

test.describe("a control that is moved in the page", () => {
  /** The controls that show a state, by their ids. */
  const showing = (page: Page, state: string) =>
    page.locator(`[data-state-${state}]`).evaluateAll((controls) => controls.map((control) => control.id))

  const middleOfRow = async (page: Page, row: string) => {
    const { x, y, width, height } = (await page.locator(`#${row}`).boundingBox())!
    return { x: x + width / 2, y: y + height / 2 }
  }

  for (const kind of ["button", "switch"] as const) {
    test(`leaves no focus line where the focus is gone, a ${kind}`, async ({ open }) => {
      await open("in-rows", { with: { kind } }, async (page) => {
        await page.keyboard.press("Tab")
        await draw(page)
        expect(await showing(page, "focus")).toEqual(["first"])
        const before = await middleOfRow(page, "first")
        await page.keyboard.press("Space")
        await settle(page)
        expect((await middleOfRow(page, "first")).y).toBeGreaterThan(before.y)
        // The browser has taken the focus from what was taken out, and may not have told it.
        expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
        expect(await showing(page, "focus")).toEqual([])
        expect(
          await page.locator("#first").evaluate((control) => getComputedStyle(control).outlineStyle),
        ).toBe("none")
        // With the focus, the line is back.
        await page.evaluate(() => document.getElementById("first")!.focus())
        await draw(page)
        expect(await showing(page, "focus")).toEqual(["first"])
      })
    })

    test(`shows the line for Tab when it was moved while the user was away, a ${kind}`, async ({ open }) => {
      await open("in-rows", { with: { kind } }, async (page) => {
        const control = page.locator("#first")
        // A mouse that lets go elsewhere gives it the focus, and presses nothing.
        await mouseTo(page, await middleOfRow(page, "first"))
        await page.mouse.down()
        await mouseTo(page, { x: 5, y: 5 })
        await page.mouse.up()
        await expect(control).toBeFocused()
        // The user goes to another window, and the rows change their places meanwhile.
        await control.evaluate((it) => it.dispatchEvent(new FocusEvent("blur")))
        await draw(page)
        await control.evaluate((it: HTMLElement) => it.click())
        await settle(page)
        expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
        const reached: string[] = []
        while (!reached.includes("first") && reached.length < 5) {
          await page.keyboard.press("Tab")
          await draw(page)
          reached.push(await page.evaluate(() => document.activeElement!.id))
        }
        expect(reached.at(-1)).toBe("first")
        expect(await showing(page, "focus")).toEqual(["first"])
      })
    })

    test(`is hovered only while the mouse is on it, a ${kind}`, async ({ open }) => {
      await open("in-rows", { with: { kind } }, async (page) => {
        const top = await middleOfRow(page, "first")
        await mouseTo(page, top)
        await page.mouse.down()
        await page.mouse.up()
        await settle(page)
        expect((await middleOfRow(page, "first")).y).toBeGreaterThan(top.y)
        // The row that has come here is under the mouse now, as soon as that moves.
        await mouseTo(page, { x: top.x + 2, y: top.y })
        expect(await showing(page, "hover")).toEqual(["second"])
        await mouseTo(page, { x: 5, y: 5 })
        expect(await showing(page, "hover")).toEqual([])
        await mouseTo(page, await middleOfRow(page, "first"))
        expect(await showing(page, "hover")).toEqual(["first"])
      })
    })
  }
})

test.describe("a page from a server whose scripts come late", () => {
  /** The states that a control shows, and whether it has the focus line. */
  const lookOf = (page: Page, id: string) =>
    page.locator(`#${id}`).evaluate((control) => ({
      states: control.getAttributeNames().filter((name) => name.startsWith("data-state-")),
      line: getComputedStyle(control).outlineStyle,
    }))

  const IDS = ["button", "link", "switch"]

  test("shows the focus line of a control before them and after them", async ({ asleep: { page, wake } }) => {
    for (const id of IDS) {
      await page.keyboard.press("Tab")
      await expect(page.locator(`#${id}`)).toBeFocused()
      expect(await lookOf(page, id), id).toEqual({ states: [], line: "solid" })
      const line = ["outline-width", "outline-offset", "outline-color"]
      const seen = await page.locator(`#${id}`).evaluate((control, line) => {
        const style = getComputedStyle(control)
        return line.map((name) => style.getPropertyValue(name))
      }, line)
      expect(seen, id).toEqual(["2px", "2px", await colorOf(page, "ring")])
    }
    await wake()
    expect(await lookOf(page, "switch")).toEqual({ states: ["data-state-focus"], line: "solid" })
    // From here on the control says when the line shows, and the browser no more: this press ends it.
    await page.locator("#switch").click()
    await expect(page.locator("#switch")).toBeFocused()
    expect((await lookOf(page, "switch")).line).toBe("none")
    await page.keyboard.press("Shift+Tab")
    expect(await lookOf(page, "link")).toEqual({ states: ["data-state-focus"], line: "solid" })
  })

  test("shows none for a click, neither before them nor after them", async ({ asleep: { page, wake } }) => {
    await page.locator("#button").click()
    await page.mouse.move(5, 5)
    await expect(page.locator("#button")).toBeFocused()
    expect(await lookOf(page, "button")).toEqual({ states: [], line: "none" })
    await wake()
    await expect(page.locator("#button")).toBeFocused()
    expect(await lookOf(page, "button")).toEqual({ states: [], line: "none" })
  })

  test("shows the hover of a mouse that was there before them", async ({ asleep: { page, wake } }) => {
    for (const id of IDS) await page.locator(`#${id}`).hover()
    const { x, y } = (await page.locator("#switch").boundingBox())!
    await wake()
    // Where there is a touch screen too, a finger may have been there, so only a move tells.
    const isMouse = await page.evaluate(() => !matchMedia("(any-pointer: coarse)").matches)
    expect((await lookOf(page, "switch")).states).toEqual(isMouse ? ["data-state-hover"] : [])
    await page.mouse.move(x + 6, y + 6)
    expect((await lookOf(page, "switch")).states).toEqual(["data-state-hover"])
    await page.mouse.move(5, 5)
    expect((await lookOf(page, "switch")).states).toEqual([])
  })

  test("shows no hover for a finger that was there before them", async ({ browser, served }) => {
    const context = await browser.newContext({ ...FINGER })
    const page = await openBundle(context, served.bundle, served.rendered.controls)
    const { x, y } = (await page.locator("#switch").boundingBox())!
    await page.mouse.move(x + 4, y + 4)
    await page.locator("#button").tap()
    await page.evaluate(() => (window as never as Waking).wake())
    expect((await lookOf(page, "button")).states).toEqual([])
    // A mouse beside the touch screen tells with its next move that it is there.
    expect((await lookOf(page, "switch")).states).toEqual([])
    await page.mouse.move(x + 6, y + 6)
    expect((await lookOf(page, "switch")).states).toEqual(["data-state-hover"])
    await context.close()
  })
})

for (const svelte of ["newest", "oldest"] as const)
  test.describe(`with the ${svelte} Svelte, a page from a server whose scripts come late`, () => {
    test.use({ svelte })

    for (const id of ["button", "link", "in-a-card"])
      test(`keeps the focus on #${id}`, async ({ asleep: { page, wake } }) => {
        const control = page.locator(`#${id}`)
        await control.focus()
        await control.evaluate((it) => {
          const told: string[] = []
          for (const type of ["focus", "blur"]) it.addEventListener(type, () => told.push(type))
          Object.assign(window, { focused: { it, told } })
        })
        await wake()
        await expect(control).toBeFocused()
        expect(
          await control.evaluate((it) => {
            const { focused } = window as never as { focused: { it: Element; told: string[] } }
            return { isSame: focused.it === it, told: focused.told }
          }),
        ).toEqual({ isSame: true, told: [] })
      })

    test("has disabled what stands in a disabled fieldset, and dims it with the scripts", async ({
      asleep: { page, wake },
    }) => {
      const look = (id: string) =>
        page.locator(`#off-${id}`).evaluate((it) => ({
          disabled: it.matches(":disabled, [aria-disabled=true]:not([href])"),
          opacity: getComputedStyle(it).opacity,
          states: it.getAttributeNames().filter((name) => name.startsWith("data-state-")),
        }))
      const all = ["toggle", "button", "switch"]
      // No server knows of the fieldset. The browser disables what is no link.
      for (const id of all) expect(await look(id), id).toEqual({ disabled: true, opacity: "1", states: [] })
      await wake()
      for (const id of [...all, "link"]) {
        await page.locator(`#off-${id}`).hover({ force: true })
        await expect(page.locator(`#off-${id}`), id).toHaveCSS("opacity", "0.5")
        expect((await look(id)).disabled, id).toBe(true)
        expect((await look(id)).states, id).toEqual(["data-state-disabled"])
      }
    })

    for (const [what, text] of [
      ["#text", "Shown in shared sessions."],
      ["#card [data-part=title]", "Account"],
    ] as const)
      test(`keeps the text selected in ${what}`, async ({ asleep: { page, wake } }) => {
        const selected = () => page.evaluate(() => String(getSelection()).trim())
        await page.locator(what).evaluate((it) => getSelection()!.selectAllChildren(it))
        expect(await selected()).toBe(text)
        await wake()
        expect(await selected()).toBe(text)
      })
  })

test.describe("a control in the document of another window", () => {
  /** The control in the frame, once it is drawn with its styles, and where its middle is on the page. */
  async function controlIn(page: Page, width: string) {
    const control = page.frameLocator("iframe").locator("[data-pressable]")
    await expect(control).toHaveCSS("width", width)
    const box = (await control.boundingBox())!
    return { control, middle: { x: box.x + box.width / 2, y: box.y + box.height / 2 } }
  }

  const states = (control: Locator) =>
    control.evaluate((it) => it.getAttributeNames().filter((name) => name.startsWith("data-state-")))

  test("does not look pressed any more when the mouse has let go", async ({ open }) => {
    await open("in-a-frame", { with: { kind: "switch", beside: "nothing" } }, async (page) => {
      const { control, middle } = await controlIn(page, "48px")
      await mouseTo(page, middle)
      await page.mouse.down()
      await draw(page)
      expect(await states(control)).toEqual(["data-state-hover", "data-state-pressed"])
      await page.mouse.up()
      await draw(page)
      expect(await states(control)).toEqual(["data-state-hover"])
      expect(await events(page)).toEqual([["onPress"]])
    })
  })

  test("answers beside itself again once nothing else is there", async ({ open }) => {
    await open("in-a-frame", { with: { kind: "small", beside: "button" } }, async (page) => {
      const { control, middle } = await controlIn(page, "12px")
      const beside = { x: middle.x + 6 + 2, y: middle.y }
      await mouseTo(page, middle)
      await mouseTo(page, beside)
      expect(await states(control)).toEqual([])
      await page
        .frameLocator("iframe")
        .locator("#behind")
        .evaluate((button) => (button.style.visibility = "hidden"))
      await mouseTo(page, { x: beside.x + 40, y: beside.y })
      await page.mouse.click(beside.x, beside.y)
      expect(await events(page)).toEqual([["onPress"]])
    })
  })
})

test.describe("a control in a shadow root", () => {
  type Host = HTMLElement & { control: HTMLElement }

  const statesIn = (page: Page, host: string) =>
    page
      .locator(`#${host}`)
      .evaluate((host: Host) =>
        host.control.getAttributeNames().filter((name) => name.startsWith("data-state-")),
      )

  const middleIn = (page: Page, host: string) =>
    page.locator(`#${host}`).evaluate((host: Host) => {
      const { x, y, width, height } = host.control.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    })

  /** The first element changes places with the second one, as in a list that is sorted. */
  const swap = (page: Page) =>
    page.evaluate(() => document.getElementById("second")!.after(document.getElementById("first")!))

  for (const mode of ["open", "closed"] as const) {
    test(`leaves no focus line behind when what holds the ${mode} root is moved`, async ({ open }) => {
      await open("in-shadow-roots", { with: { mode } }, async (page) => {
        await page.keyboard.press("Tab")
        await draw(page)
        expect(await statesIn(page, "first")).toEqual(["data-state-focus"])
        await swap(page)
        await draw(page)
        expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
        expect(await statesIn(page, "first")).toEqual([])
      })
    })

    test(`keeps its states while the mouse moves on it, and no longer, in a root that is ${mode}`, async ({
      open,
    }) => {
      await open("in-shadow-roots", { with: { mode } }, async (page) => {
        const { x, y } = await middleIn(page, "first")
        await mouseTo(page, { x, y })
        await page.mouse.down()
        await draw(page)
        const both = ["data-state-hover", "data-state-pressed"]
        expect(await statesIn(page, "first")).toEqual(both)
        const changes = await page.evaluateHandle(() => {
          const { control } = document.getElementById("first") as Host
          const seen: string[] = []
          new MutationObserver((all) => all.forEach((one) => seen.push(one.attributeName!))).observe(
            control,
            {
              attributeFilter: ["data-state-hover", "data-state-pressed"],
            },
          )
          return seen
        })
        for (let step = 1; step <= 5; step++) await mouseTo(page, { x: x + step, y })
        expect(await changes.jsonValue()).toEqual([])
        await page.mouse.up()
        expect(await events(page)).toEqual([["onPress"]])
        await swap(page)
        await mouseTo(page, { x: 5, y: 5 })
        expect(await statesIn(page, "first")).toEqual([])
      })
    })
  }
})

test("a control that is disabled loses the focus and its line, and has neither when it is back", async ({
  open,
}) => {
  await open("Button", { with: { label: "Save changes" } }, async (page) => {
    await page.keyboard.press("Tab")
    await draw(page)
    expect(await statesOf(page)).toEqual(["focus"])
    await set(page, { disabled: true })
    expect(await statesOf(page)).toEqual(["disabled"])
    await set(page, { disabled: false })
    await settle(page)
    expect(await focusedPart(page)).toBe(null)
    expect(await statesOf(page)).toEqual([])
  })
})

for (const tabindex of [0, undefined, 2])
  test(`a disabled link has no focus and no place in the order of Tab, when the application says ${tabindex ?? "nothing"}`, async ({
    open,
  }) => {
    const given = tabindex === undefined ? {} : { tabindex }
    const link = (page: Page) => page.locator("a[data-pressable]")
    const isFocused = (page: Page) => link(page).evaluate((it) => it === document.activeElement)
    for (const [name, options, off] of [
      ["in-a-fieldset", { kind: "link", ...given }, "fieldset"],
      ["in-a-fieldset", { kind: "link", ...given }, "disabled"],
      ["in-a-field", { control: "button", own: { label: "Help", href: "#help", ...given } }, "disabled"],
    ] as const)
      await open(name, { with: options }, async (page) => {
        const how = `${name}, ${off}`
        await page.keyboard.press("Tab")
        await draw(page)
        expect(await isFocused(page), how).toBe(true)
        // It gives up the focus that it has, and gets none until it is enabled again.
        await set(page, { [off]: true })
        await settle(page)
        expect(await isFocused(page), how).toBe(false)
        await page.keyboard.press("Tab")
        await page.keyboard.press("Shift+Tab")
        expect(await isFocused(page), how).toBe(false)
        expect(await link(page).getAttribute("tabindex"), how).toBe(null)
        await set(page, { [off]: false })
        await settle(page)
        expect(await isFocused(page), how).toBe(false)
        expect(await link(page).getAttribute("tabindex"), how).toBe(String(tabindex ?? 0))
      })
  })

test("a control inside its label is pressed once, by the text and by itself", async ({ open }) => {
  await open("with-a-label", {}, async (page) => {
    const [text, control] = [await boxOf(page, "other"), await middleOf(page, "reset")]
    await page.mouse.click(control.x, control.y)
    expect(await events(page)).toEqual([["onPress", true]])
    await page.mouse.click(text.left + 4, (text.top + text.bottom) / 2)
    expect(await events(page)).toEqual([
      ["onPress", true],
      ["onPress", false],
    ])
  })
})
