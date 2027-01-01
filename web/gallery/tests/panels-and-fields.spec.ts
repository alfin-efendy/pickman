// A panel whose trigger stands in an Input Group or in a Field, and a press beside a text field while a panel is
// open. It runs in three browsers.

import type { Page } from "@playwright/test"

import { boxOf, draw, events, expect, set, settle, statesOf, styleOf, test, wait } from "./controls/controls"
import { timesHeard } from "./controls/heard"
import { APART, isThere, key, near, placeOf } from "./controls/on-a-popover"
import type { Stage } from "./runner/page"

declare const stage: Stage

const HERE = "popover-in-a-group"
const window = { width: 700, height: 600 }
const AROUND = ["group", "field", "group in a field"] as const

const part = (page: Page, name: string) => page.locator(`[data-part="${name}"]`).first()
const isFocused = (page: Page, name: string) =>
  part(page, name).evaluate((element) => document.activeElement === element)
const told = async (page: Page, asked: string) =>
  (await events(page)).flatMap(([event, what]) => (event === asked ? [what] : []))

/** The texts that name and describe an element, for a screen reader. */
const textsOf = (page: Page, name: string) =>
  part(page, name).evaluate((element) => {
    const texts = (attribute: string) =>
      (element.getAttribute(attribute) ?? "")
        .split(" ")
        .filter(Boolean)
        .map((id) => document.getElementById(id)!.textContent.trim())
    return {
      name: texts("aria-labelledby").join(" ") || element.getAttribute("aria-label"),
      description: texts("aria-describedby"),
      invalid: element.getAttribute("aria-invalid") === "true",
    }
  })

/** A press of the mouse in the middle of the first element that this finds. */
async function click(page: Page, selector: string) {
  const { x, y, width, height } = (await page.locator(selector).first().boundingBox())!
  await page.mouse.click(x + width / 2, y + height / 2)
  await draw(page)
}

test.describe("what stands in a panel", () => {
  for (const around of AROUND)
    test(`takes nothing from the ${around} around its trigger`, async ({ open }) => {
      const given = { around, open: true, invalid: true, error: "Enter an amount." }
      await open(HERE, { window, with: given }, async (page) => {
        expect(await textsOf(page, "first")).toEqual({ name: "Colour", description: [], invalid: false })
        expect(await textsOf(page, "inside")).toMatchObject({ description: [], invalid: false })
        expect(await textsOf(page, "second")).toEqual({
          name: "Notes",
          description: ["#", "in it", "Kept here."],
          invalid: false,
        })
        // Each has a frame of its own.
        expect(await part(page, "first").getAttribute("data-text-frame")).toBe("")
        expect(await styleOf(page, "first", "padding-left", "opacity")).toEqual(["16px", "1"])
        await part(page, "first").focus()
        await settle(page)
        expect(await statesOf(page, "first")).toEqual(["focus"])
        // The line of the group around the trigger is that of its own Input.
        if (around !== "field") expect(await statesOf(page, "frame")).toEqual(["error"])
      })
    })

  test("is not disabled with them", async ({ open }) => {
    for (const around of AROUND) {
      const off = around === "group" ? { isOff: true } : { disabled: true }
      await open(HERE, { window, with: { around, open: true, ...off } }, async (page) => {
        expect(await part(page, "control").isDisabled(), around).toBe(true)
        for (const name of ["first", "inside", "second"])
          expect(await part(page, name).isDisabled(), `${name} in a ${around}`).toBe(false)
        await click(page, '[data-part="inside"]')
        expect(await told(page, "onPress"), around).toEqual(["Go"])
      })
    }
  })

  test("closes nothing by a press on a text or a label in there, which leads to its own Input", async ({
    open,
  }) => {
    for (const around of AROUND)
      await open(HERE, { window, with: { around, open: true } }, async (page) => {
        for (const text of ["startText", "label", "endText"]) {
          await part(page, "first").focus()
          await click(page, `[data-use="inner"] [data-part="${text}"]`)
          expect(await isFocused(page, "second"), `${text} in a ${around}`).toBe(true)
        }
        expect(await events(page), around).toEqual([])
        expect(await isThere(page), around).toBe(true)
      })
  })
})

test.describe("a panel on a Button of an Input Group ends what the group does to its Buttons", () => {
  test("a label in there changes its Switch, and so does the Switch itself", async ({ open }) => {
    for (const around of ["group", "group in a field"] as const)
      await open(HERE, { window, with: { around, open: true, hasSwitch: true } }, async (page) => {
        for (const selector of ["label", "[role=switch]"])
          await click(page, `[data-use="sounds"] ${selector}`)
        expect(await told(page, "onPress"), around).toEqual(["sounds true", "sounds false"])
      })
  })

  test("a Button in there that gets another name while a key holds it is pressed as elsewhere", async ({
    open,
  }) => {
    await open(HERE, { window, with: { open: true } }, async (page) => {
      await part(page, "inside").focus()
      await page.keyboard.down("Enter")
      await set(page, { inside: "Once more" })
      await page.keyboard.down("Enter")
      await page.keyboard.up("Enter")
      await draw(page)
      expect(await told(page, "onPress")).toEqual(["Go", "Once more"])
    })
  })

  test("a Button in there keeps no room for an ellipsis, and that of the group does", async ({ open }) => {
    await open(HERE, { window, with: { open: true } }, async (page) => {
      const tight = (name: string) =>
        part(page, name).evaluate(
          (button) => button.querySelector<HTMLElement>("[data-cut-text]")!.dataset["tight"] ?? null,
        )
      expect(await tight("control")).toBe("cut")
      expect(await tight("inside")).toBe(null)
    })
  })
})

test.describe("a press beside the text of an Input", () => {
  test("closes a panel elsewhere, and gives the Input the focus once", async ({ open }) => {
    for (const text of ["startText", "endText", "label"])
      for (const hadFocus of [false, true])
        await open(HERE, { window, with: { around: "group in a field" } }, async (page) => {
          if (hadFocus) await part(page, "outer").focus()
          await click(page, '[data-use="elsewhere"] button')
          await settle(page)
          const before = await events(page)
          expect(before.at(-1)).toEqual(["onPress", "elsewhere true"])
          await click(page, `[data-part="${text}"]`)
          await settle(page)
          const when = `${text}, ${hadFocus}`
          expect((await events(page)).slice(before.length), when).toEqual([
            ["onPress", "elsewhere false"],
            ["onOther", "focus"],
          ])
          expect(await isFocused(page, "outer"), when).toBe(true)
          expect(await page.locator("[role=dialog]").count(), when).toBe(0)
        })
  })

  test("closes the panel that hangs on a Button of the same group", async ({ open }) => {
    await open(HERE, { window }, async (page) => {
      await click(page, '[data-part="control"]')
      await settle(page)
      await click(page, '[data-part="startText"]')
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", "panel true"],
        ["onPress", "panel false"],
        ["onOther", "focus"],
      ])
      expect(await isFocused(page, "outer")).toBe(true)
    })
  })
})

test.describe("a panel on a Button of an Input Group", () => {
  test("opens with a press and with a key, and gives the focus back to its Button", async ({ open }) => {
    await open(HERE, { window }, async (page) => {
      await click(page, '[data-part="control"]')
      await settle(page)
      expect(await isFocused(page, "first")).toBe(true)
      await key(page, "Escape")
      await settle(page)
      expect(await isFocused(page, "control")).toBe(true)
      await key(page, "Enter")
      await settle(page)
      expect(await isFocused(page, "first")).toBe(true)
      expect(await told(page, "onPress")).toEqual(["panel true", "panel false", "panel true"])
    })
  })

  // Four Buttons in the room of three, so the row has moved to show the last one.
  for (const how of ["a key", "a mouse"])
    test(`keeps the row where it is as long as the focus is in there, opened by ${how}`, async ({ open }) => {
      const others = ["One", "Two", "Three"]
      await open(HERE, { window, with: { room: 120, others } }, async (page) => {
        const rest = (await boxOf(page, "control")).left
        await part(page, "outer").focus()
        for (const _ of [...others, "Settings"]) await page.keyboard.press("Tab")
        await settle(page)
        expect(await isFocused(page, "control")).toBe(true)
        const trigger = await boxOf(page, "control")
        expect(trigger.left).toBeLessThan(rest - 20)

        if (how === "a key") await key(page, "Enter")
        else await click(page, '[data-part="control"]')
        await settle(page)
        for (const name of ["first", "inside", "second"]) {
          expect(await isFocused(page, name)).toBe(true)
          expect(await boxOf(page, "control"), name).toEqual(trigger)
          expect(near((await placeOf(page)).distance, APART), name).toBe(true)
          await page.keyboard.press("Tab")
          await settle(page)
        }
        // Behind its last control it closes, and the page goes on behind the group.
        expect(await told(page, "onPress")).toEqual(["panel true", "panel false"])
        expect((await boxOf(page, "control")).left).toBe(rest)
      })
    })

  test("follows it when the frame moves with an error, and when it changes its width", async ({ open }) => {
    await open(HERE, { window, with: { open: true } }, async (page) => {
      const start = await placeOf(page)
      expect(near(start.distance, APART)).toBe(true)
      await set(page, { invalid: true })
      await wait(page, 75)
      const moved = await placeOf(page)
      expect(moved.trigger.left - start.trigger.left).toBeCloseTo(-6, 1)
      expect(moved.panel.left - start.panel.left).toBeCloseTo(-6, 1)
      await settle(page)
      await set(page, { room: 300 })
      await settle(page)
      const narrow = await placeOf(page)
      expect(narrow.trigger.left - start.trigger.left).toBeCloseTo(-100, 1)
      expect(narrow.panel.left - start.panel.left).toBeCloseTo(-100, 1)
      expect(near(narrow.distance, APART)).toBe(true)
    })
  })

  test("takes no room in the row, and the frame shows no pointer that is over the panel", async ({
    open,
  }) => {
    await open(HERE, { window }, async (page) => {
      const before = await boxOf(page, "outer")
      await set(page, { open: true })
      await settle(page)
      expect(await boxOf(page, "outer")).toEqual(before)
      const { left, bottom } = await boxOf(page, "panel")
      await page.mouse.move(left + 20, bottom - 8)
      await draw(page)
      expect(await statesOf(page, "frame")).toEqual([])
    })
  })
})

test.describe("a panel that leaves", () => {
  const CHECKED = "checked-in-a-popover"
  /** What a screen reader has been given to say by itself. */
  const said = (page: Page) => page.locator('body > [aria-live="polite"] > *').allTextContents()
  const ERROR = "Enter a colour."
  const PLACES = ["in a panel", "in a panel in a panel"] as const

  const WAYS: { [way: string]: (page: Page) => Promise<unknown> } = {
    Escape: (page) => page.keyboard.press("Escape"),
    "a press on the page": (page) => page.mouse.click(650, 550),
    "a press on a Button": (page) => click(page, '[data-part="behind"]'),
    Tab: (page) => page.keyboard.press("Tab"),
    "the application": (page) => set(page, { open: false }),
  }

  for (const [way, close] of Object.entries(WAYS))
    test(`says no error that comes because the focus has left, with ${way}`, async ({ open }) => {
      for (const where of PLACES)
        await open(CHECKED, { window, with: { open: true, where } }, async (page) => {
          await part(page, "input").focus()
          await close(page)
          await draw(page)
          await settle(page)
          expect(await isThere(page, "input"), where).toBe(false)
          expect(await said(page), where).toEqual([])
        })
    })

  for (const [way, close] of Object.entries(WAYS))
    test(`says no error that has come just before, with ${way}`, async ({ open }) => {
      await open(CHECKED, { window, with: { open: true, checks: false } }, async (page) => {
        await part(page, "input").focus()
        await draw(page)
        // No frame is drawn in between, so the error still waits for the focus.
        await page.evaluate((error) => stage.set({ error }), ERROR)
        await close(page)
        await draw(page)
        await settle(page)
        expect(await isThere(page, "input")).toBe(false)
        expect(await said(page)).toEqual([])
      })
    })

  test("says an error again when it turns round, and only once", async ({ open }) => {
    for (const where of PLACES)
      await open(CHECKED, { window, with: { open: true, where } }, async (page) => {
        await part(page, "input").focus()
        await set(page, { open: false })
        await wait(page, 40)
        expect(await said(page), where).toEqual([])
        await set(page, { open: true })
        await settle(page)
        await draw(page)
        // An inner panel stays away, and nothing of it is said.
        expect(await said(page), where).toEqual(where === "in a panel" ? [ERROR] : [])
        if (where !== "in a panel") return
        await set(page, { error: "Another one." })
        await settle(page)
        await draw(page)
        expect(await said(page)).toEqual([ERROR, "Another one."])
      })
  })

  test("hides a live Badge, so that its new label is not said either", async ({ open, browserName }) => {
    await open(CHECKED, { window, with: { open: true } }, async (page) => {
      expect(await timesHeard(page, "Saved")).toBe(1)
      await set(page, { open: false, badge: "Lost" })
      await wait(page, 40)
      expect(await isThere(page, "badge")).toBe(true)
      expect(await part(page, "badge").evaluate((badge) => badge.closest("[inert]") !== null)).toBe(true)
      // Only Chromium shows its tree for screen readers, and what Playwright makes of the others holds what is inert.
      if (browserName === "chromium") expect(await timesHeard(page, "Lost")).toBe(0)
      expect(await said(page)).toEqual([])
    })
  })

  test("and one that stays says it, as a Field on the page does", async ({ open }) => {
    for (const where of [...PLACES, "on the page"] as const)
      await open(CHECKED, { window, with: { open: true, where } }, async (page) => {
        await part(page, "input").focus()
        await click(page, '[data-part="before"]')
        for (let frame = 0; frame < 3; frame++) await draw(page)
        expect(await said(page), where).toEqual([ERROR])
      })
    // The application does not take what the Popover says.
    await open(CHECKED, { window, with: { open: true, takes: false } }, async (page) => {
      await part(page, "input").focus()
      await click(page, '[data-part="behind"]')
      for (let frame = 0; frame < 3; frame++) await draw(page)
      expect(await told(page, "onPress")).toEqual(["false"])
      expect(await said(page)).toEqual([ERROR])
    })
  })
})
