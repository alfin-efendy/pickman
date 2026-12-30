// What a case of Field cannot say: what its label does to each control, how an error comes and who says it, the
// room between its parts, and the page before its scripts. It runs in three browsers. What a screen reader gets
// stands in fields-told.spec.ts, because only Chromium hands it out.

import type { Page } from "@playwright/test"

import { boxOf, colorOf, draw, events, expect, set, settle, styleOf, test, wait } from "./controls/controls"
import { CONTROLS, type ControlName } from "./controls/names-of-controls"
import type { Stage } from "./runner/page"

declare const stage: Stage

const FIELD = "a-field"
const ERROR = "Enter a name."

const part = (page: Page, name: string) => page.locator(`[data-part="${name}"]`).first()

/** What has the focus: the text field, the chosen item of a group, a button with a role of its own, or nobody. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const it = document.activeElement!
    if (it === document.body) return null
    return it.matches("input, textarea") ? "field" : (it.getAttribute("role") ?? it.localName)
  })

const told = async (page: Page, asked: string) =>
  (await events(page)).flatMap(([event, what]) => (event === asked ? [what] : []))
const pressed = (page: Page) => told(page, "onPress")
const focusTold = (page: Page) => told(page, "onOther")

/** What a screen reader has said by itself. */
const said = (page: Page) => page.evaluate(() => stage.outcome().said)

async function pressLabel(page: Page) {
  const { left, top, height } = await boxOf(page, "label")
  await page.mouse.click(left + 3, top + height / 2)
  await draw(page)
}

/** What takes the focus of each control, inside the Field. */
const TAKES = '[data-part="root"] :is(input:not([type=hidden]), textarea, [tabindex="0"])'

test.describe("the label of a Field", () => {
  /** What has the focus after a press on the label, and what has changed. */
  const LEADS: { [control in ControlName]: { focus: string; tells: unknown[] } } = {
    input: { focus: "field", tells: [] },
    textarea: { focus: "field", tells: [] },
    "input-group": { focus: "field", tells: [] },
    "radio-group": { focus: "radio", tells: [] },
    "toggle-group": { focus: "radio", tells: [] },
    checkbox: { focus: "checkbox", tells: ["true"] },
    switch: { focus: "switch", tells: ["true"] },
    toggle: { focus: "button", tells: [] },
    button: { focus: "button", tells: [] },
  }

  for (const control of CONTROLS) {
    const { focus, tells } = LEADS[control]
    const isGroup = control === "radio-group" || control === "toggle-group"

    test(`does to a ${control} what a Label does`, async ({ open }) => {
      // Which entry of a group Tab reaches is for the group to say.
      const owns = [{}, { id: "mine" }, ...(isGroup ? [] : [{ tabindex: -1 }])]
      for (const around of [0, 2])
        for (const own of owns)
          await open(FIELD, { with: { control, around, own } }, async (page) => {
            const when = JSON.stringify({ around, own })
            await pressLabel(page)
            // Safari gives no focus to a button that a label presses.
            if (tells.length === 0) expect(await focused(page), when).toBe(focus)
            expect(await pressed(page), when).toEqual(tells)
            // Of a group, it is the entry in the order of Tab, and no line shows after a press.
            if (isGroup) expect(await page.locator(":focus").getAttribute("aria-checked")).toBe("true")
            expect(await page.locator("button[data-state-focus]").count(), when).toBe(0)
          })
    })

    test(`does nothing to a ${control} in a disabled Field, which dims once`, async ({ open }) => {
      const own = control === "input" ? { disabled: true } : {}
      await open(FIELD, { with: { control, disabled: true, own } }, async (page) => {
        await pressLabel(page)
        expect(await focused(page)).toBe(null)
        const it = page.locator('[data-part="root"] :is(input, textarea, button)').first()
        await it.click({ force: true })
        expect(await focused(page)).toBe(null)
        await page.keyboard.press("Tab")
        expect(await page.locator(":focus").getAttribute("data-part")).toBe("other")
        expect(await pressed(page)).toEqual([])
        expect(await styleOf(page, "root", "opacity")).toEqual(["0.5"])
        const inside = await page
          .locator('[data-part="root"] *')
          .evaluateAll((all) => all.map((one) => getComputedStyle(one).opacity))
        expect([...new Set(inside)]).toEqual(["1"])
      })
    })
  }

  test("counts only when the press ends on it, and not beside its text", async ({ open }) => {
    for (const control of ["input", "switch", "toggle"] as const)
      await open(FIELD, { with: { control } }, async (page) => {
        const label = await boxOf(page, "label")
        const y = label.top + label.height / 2
        const [inside, outside] = [label.right - 2, label.right + 6]
        for (const [from, to] of [
          [inside, outside],
          [outside, inside],
          [outside, outside],
        ] as const) {
          await page.mouse.move(from, y)
          await page.mouse.down()
          await page.mouse.move(to, y)
          await page.mouse.up()
          await draw(page)
          expect(await focused(page), control).toBe(null)
          expect(await pressed(page), control).toEqual([])
        }
      })
  })

  test("does not take the focus from its control for a moment", async ({ open }) => {
    for (const control of ["input", "textarea", "input-group"] as const)
      await open(FIELD, { with: { control } }, async (page) => {
        await page.locator(TAKES).first().focus()
        await pressLabel(page)
        expect(await focused(page), control).toBe("field")
        expect(await focusTold(page), control).toEqual(["focus"])
      })
  })

  test("leads to another control that has taken the place of the first one", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      for (const [control, focus] of [
        ["radio-group", "radio"],
        ["input-group", "field"],
        ["toggle", "button"],
        ["textarea", "field"],
      ] as const) {
        await set(page, { control })
        await part(page, "other").focus()
        await pressLabel(page)
        expect(await focused(page), control).toBe(focus)
      }
    })
  })
})

test.describe("an error of a Field", () => {
  const drawn = async (page: Page) => {
    const [opacity, translate] = await styleOf(page, "error", "opacity", "translate")
    return { opacity: Number(opacity), y: translate === "none" ? 0 : parseFloat(translate!.split(" ")[1]!) }
  }
  const has = async (page: Page, name: string) => (await part(page, name).count()) > 0

  test("enters from 4 above in 200 ms in place of the description, which is back at once", async ({
    open,
  }) => {
    await open(FIELD, { with: { description: "Shown to the agent." } }, async (page) => {
      const place = await boxOf(page, "description")
      for (const _ of ["the first time", "once more"]) {
        await set(page, { error: ERROR })
        expect(await has(page, "description")).toBe(false)
        expect(await drawn(page)).toEqual({ opacity: 0, y: -4 })
        await wait(page, 100)
        const half = await drawn(page)
        // The curve `out` is almost at its end by then.
        expect(half.opacity).toBeGreaterThan(0.9)
        expect(half.opacity).toBeLessThan(1)
        expect(half.y).toBeCloseTo(-4 * (1 - half.opacity), 3)
        await wait(page, 100)
        expect(await drawn(page)).toEqual({ opacity: 1, y: 0 })
        expect(await boxOf(page, "error")).toMatchObject({ left: place.left, top: place.top })
        await set(page, { error: undefined })
        expect(await has(page, "error")).toBe(false)
        expect(await boxOf(page, "description")).toEqual(place)
        expect(await styleOf(page, "description", "opacity", "translate")).toEqual(["1", "none"])
      }
    })
  })

  test("stands still when it was there at the start, and with another text", async ({ open }) => {
    await open(FIELD, { with: { error: ERROR } }, async (page) => {
      expect(await drawn(page)).toEqual({ opacity: 1, y: 0 })
      expect(await styleOf(page, "control", "translate")).toEqual(["none"])
      await set(page, { error: "Enter another name." })
      expect(await drawn(page)).toEqual({ opacity: 1, y: 0 })
      expect((await part(page, "error").textContent())!.trim()).toBe("Enter another name.")
    })
  })

  test("only fades under reduced motion, and moves again when that ends with it", async ({ open }) => {
    await open(FIELD, { with: { reduced: true } }, async (page) => {
      await set(page, { error: ERROR })
      expect(await drawn(page)).toEqual({ opacity: 0, y: 0 })
      await wait(page, 100)
      const { opacity, y } = await drawn(page)
      expect([opacity > 0.9 && opacity < 1, y]).toEqual([true, 0])
      await set(page, { error: undefined })
      await set(page, { error: ERROR, reduced: false })
      expect(await drawn(page)).toEqual({ opacity: 0, y: -4 })
      await wait(page, 75)
      expect(parseFloat((await styleOf(page, "control", "translate"))[0]!)).toBeCloseTo(-6, 1)
      await set(page, { reduced: true })
      await wait(page, 16)
      const now = await drawn(page)
      expect(now.y).toBe(0)
      expect(now.opacity).toBeLessThan(1)
    })
  })

  test("goes on with its movement when the control becomes another one", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      await set(page, { error: ERROR })
      await wait(page, 48)
      const before = await drawn(page)
      await set(page, { control: "switch" })
      expect(await drawn(page)).toEqual(before)
      await wait(page, 48)
      const { opacity } = await drawn(page)
      expect(opacity).toBeGreaterThan(before.opacity)
      expect(opacity).toBeLessThan(1)
      await settle(page)
      expect(await said(page)).toEqual([ERROR])
    })
  })

  test("that is empty is none, and so is an empty description", async ({ open }) => {
    await open(FIELD, { with: { error: "", description: "" } }, async (page) => {
      expect([await has(page, "error"), await has(page, "description")]).toEqual([false, false])
      expect(await part(page, "control").getAttribute("aria-describedby")).toBe(null)
      expect(await part(page, "control").getAttribute("aria-invalid")).not.toBe("true")
      expect((await boxOf(page, "root")).bottom).toBeCloseTo((await boxOf(page, "control")).bottom, 1)
    })
  })

  test("changes nothing in the look of a Switch, a Toggle and a Toggle Group", async ({ open }) => {
    for (const control of ["switch", "toggle", "toggle-group"] as const)
      await open(FIELD, { with: { control } }, async (page) => {
        const it = page.locator("[role=switch], [role=radiogroup], [aria-pressed]").first()
        const look = () =>
          it.evaluate((element) =>
            [element, ...element.querySelectorAll("*")].map((one) => {
              const style = getComputedStyle(one)
              const { color, backgroundColor, boxShadow, outlineStyle, translate, opacity } = style
              return [color, backgroundColor, boxShadow, outlineStyle, translate, opacity]
            }),
          )
        const before = await look()
        await set(page, { error: ERROR })
        await wait(page, 75)
        expect(await look(), control).toEqual(before)
        await settle(page)
        expect(await look(), control).toEqual(before)
        expect(await it.getAttribute("aria-invalid"), control).toBe("true")
      })
  })
})

test.describe("a screen reader hears an error", () => {
  const WAYS = ["at once", "a microtask later", "in the next frame", "before it"] as const

  /** Sets options of the application and moves the focus, as one update of it does. */
  const together = (
    page: Page,
    options: Record<string, unknown>,
    to: string,
    way: (typeof WAYS)[number] = "at once",
  ) =>
    page.evaluate(
      async ({ options, to, way }) => {
        const focus = () => document.querySelector<HTMLElement>(to)!.focus()
        if (way === "before it") focus()
        void stage.set(options)
        if (way === "at once") focus()
        if (way === "a microtask later") void Promise.resolve().then(focus)
        if (way === "in the next frame") requestAnimationFrame(focus)
        await stage.draw()
        await stage.settle()
      },
      { options, to, way },
    )

  test("by itself, once each time that it comes, and never at the start", async ({ open }) => {
    await open(FIELD, { with: { error: ERROR } }, async (page) => {
      await settle(page)
      expect(await said(page)).toEqual([])
      for (const [error, heard] of [
        [undefined, []],
        [ERROR, [ERROR]],
        ["Enter another name.", [ERROR, "Enter another name."]],
        [undefined, [ERROR, "Enter another name."]],
        [ERROR, [ERROR, "Enter another name.", ERROR]],
      ] as const) {
        await set(page, { error })
        await settle(page)
        expect(await said(page)).toEqual(heard)
      }
    })
  })

  test("through a region that stood on the page before", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      const regions = page.locator("[role=status]")
      await expect(regions).toHaveCount(1)
      expect(await regions.textContent()).toBe("")
      await set(page, { error: ERROR })
      // The one that is seen speaks for nobody: a region that comes with its text is heard in some browsers alone.
      expect(await part(page, "error").getAttribute("role")).toBe("status")
      expect(await part(page, "error").getAttribute("aria-live")).toBe("off")
    })
  })

  test("not when it is gone again at once", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      for (const isLater of [false, true]) {
        await page.evaluate(
          async ({ error, isLater }) => {
            await stage.set({ error })
            const goes = () => stage.set({ error: undefined })
            if (isLater) requestAnimationFrame(goes)
            else await goes()
          },
          { error: ERROR, isLater },
        )
        await settle(page)
        await expect(part(page, "error")).toHaveCount(0)
        expect(await said(page)).toEqual([])
      }
      await set(page, { error: ERROR })
      await settle(page)
      expect(await said(page)).toEqual([ERROR])
    })
  })

  for (const control of ["input", "input-group", "radio-group", "switch"] as const)
    test(`with the ${control} alone when the focus comes with it`, async ({ open }) => {
      for (const way of WAYS)
        await open(FIELD, { with: { control } }, async (page) => {
          await part(page, "other").focus()
          await draw(page)
          await together(page, { error: ERROR }, TAKES, way)
          expect(await said(page), way).toEqual([])
          // The next one comes while the focus is there already.
          await set(page, { error: "Enter another name." })
          await settle(page)
          expect(await said(page), way).toEqual(["Enter another name."])
        })
    })

  test("with the control alone, though the application keeps the event of the focus to itself", async ({
    open,
  }) => {
    for (const way of WAYS)
      await open(FIELD, {}, async (page) => {
        await page
          .locator(TAKES)
          .evaluate((input) => input.addEventListener("focusin", (event) => event.stopPropagation()))
        await together(page, { error: ERROR }, TAKES, way)
        expect.soft(await said(page), way).toEqual([])
      })
  })

  test("by itself when the focus was there before, or goes from one item of a group to the next", async ({
    open,
  }) => {
    await open(FIELD, { with: { control: "radio-group" } }, async (page) => {
      await page.locator(TAKES).focus()
      await settle(page)
      await together(page, { error: ERROR }, "[role=radio]")
      expect(await said(page)).toEqual([ERROR])
    })
  })

  test("by itself when the focus goes to a Button beside the Input, or somewhere else", async ({ open }) => {
    for (const to of ["reset", "other"])
      await open(FIELD, { with: { control: "input-group" } }, async (page) => {
        await together(page, { error: ERROR }, `[data-part="${to}"]`)
        expect(await said(page), to).toEqual([ERROR])
      })
  })

  test("once when the focus comes to another control that takes the place of the first", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      await page.locator(TAKES).focus()
      await settle(page)
      await together(page, { error: ERROR, control: "switch" }, "[role=switch]")
      expect(await focused(page)).toBe("switch")
      expect(await said(page)).toEqual([])
    })
  })

  test("of each of two Fields: with the one that gets the focus, and of the other by itself", async ({
    open,
  }) => {
    const rows = ["blue", "red"].map((id) => ({ id, label: `Edit ${id}` }))
    await open("fields-in-a-list", { with: { rows, kind: "group" } }, async (page) => {
      const wrong = rows.map((row) => ({ ...row, error: `Mend ${row.id}.` }))
      await together(page, { rows: wrong }, '[data-part="row/blue"] input')
      expect(await said(page)).toEqual(["Mend red."])
    })
  })

  test("once when the focus only passes, and by itself when that had gone before", async ({ open }) => {
    for (const isFirst of [false, true])
      await open(FIELD, {}, async (page) => {
        await page.evaluate(
          async ({ inside, error, isFirst }) => {
            const go = () => {
              document.querySelector<HTMLElement>(inside)!.focus()
              document.querySelector<HTMLElement>('[data-part="other"]')!.focus()
            }
            if (isFirst) go()
            void stage.set({ error })
            if (!isFirst) go()
            await stage.settle()
          },
          { inside: TAKES, error: ERROR, isFirst },
        )
        expect(await said(page)).toEqual(isFirst ? [ERROR] : [])
      })
  })

  test("and never the description, also when that counts the letters", async ({ open }) => {
    const count = (letters: number) => ({ description: `${letters} of 2,000 characters` })
    await open(FIELD, { with: count(138) }, async (page) => {
      expect(await styleOf(page, "description", "font-variant-numeric")).toEqual(["tabular-nums"])
      for (const letters of [139, 140, 141]) {
        await set(page, count(letters))
        await settle(page)
      }
      expect(await said(page)).toEqual([])
      expect(await part(page, "description").textContent()).toContain("141 of 2,000")
      await set(page, { error: "2,001 of 2,000" })
      expect(await styleOf(page, "error", "font-variant-numeric")).toEqual(["tabular-nums"])
    })
  })

  test("and leaves nothing behind when the Field goes", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      await page.locator(TAKES).focus()
      const left = await page.evaluate(async (error) => {
        await stage.set({ error })
        return await stage.close()
      }, ERROR)
      expect(left).toEqual({ timers: false, frames: false })
      expect(await said(page)).toEqual([])
    })
  })
})

test.describe("the room of a Field", () => {
  /** The gaps above and below the control. */
  const gaps = (page: Page) =>
    part(page, "root").evaluate((root) => {
      const [label, control, below] = [...root.children].map((one) => one.getBoundingClientRect())
      return [control!.top - label!.bottom, below!.top - control!.bottom].map((gap) => Math.round(gap))
    })

  test("is 12 around a Radio Group and 6 around all others, also one that stands further in", async ({
    open,
  }) => {
    for (const around of [0, 2])
      for (const control of CONTROLS)
        await open(FIELD, { with: { control, around, description: "Help" } }, async (page) => {
          const is = control === "radio-group" ? 12 : 6
          expect(await gaps(page), `${control}, ${around}`).toEqual([is, is])
        })
  })

  test("follows at once when the control is another one", async ({ open }) => {
    await open(FIELD, { with: { around: 1, description: "Help" } }, async (page) => {
      expect(await gaps(page)).toEqual([6, 6])
      const now = await page.evaluate(() => {
        void stage.set({ control: "radio-group" })
        return getComputedStyle(document.querySelector('[data-part="root"]')!).rowGap
      })
      expect(now).toBe("12px")
      await set(page, { control: "switch" })
      expect(await gaps(page)).toEqual([6, 6])
    })
  })

  test("has none for a part that is not there", async ({ open }) => {
    await open(FIELD, {}, async (page) => {
      const [root, control] = [await boxOf(page, "root"), await boxOf(page, "control")]
      expect(root.bottom).toBeCloseTo(control.bottom, 1)
      expect(root.height).toBeCloseTo(20 + 6 + 40, 1)
    })
  })

  test("is that of its parent, in which its texts wrap, or that of its widest part", async ({ open }) => {
    const long = "The name that stands beside each of your messages"
    await open(FIELD, { with: { label: long, description: long, room: "180px" } }, async (page) => {
      const widthOf = async (name: string) => (await boxOf(page, name)).width
      for (const name of ["root", "control"]) expect(await widthOf(name), name).toBe(180)
      for (const name of ["label", "description"]) {
        expect(await widthOf(name), name).toBeLessThanOrEqual(180)
        expect((await boxOf(page, name)).height, name).toBeGreaterThan(30)
      }
      await set(page, { label: "Name", description: "Help", room: "fit-content" })
      expect(await widthOf("root")).toBeCloseTo(208, 1)
      await set(page, { description: long })
      const width = await widthOf("description")
      expect(width).toBeGreaterThan(208)
      for (const name of ["root", "control"]) expect(await widthOf(name), name).toBeCloseTo(width, 1)
    })
  })

  test("hands `class`, `style` and `id` to the outermost element", async ({ open }) => {
    const rest = { id: "mine", class: "of-mine", style: "margin-top: 7px" }
    await open(FIELD, { with: { rest } }, async (page) => {
      expect(await part(page, "root").getAttribute("id")).toBe("mine")
      expect(await part(page, "root").getAttribute("class")).toContain("of-mine")
      expect(await styleOf(page, "root", "margin-top")).toEqual(["7px"])
    })
  })
})

for (const svelte of ["newest", "oldest"] as const)
  test.describe(`a Field from a server with the ${svelte} Svelte, whose scripts come late`, () => {
    test.use({ svelte })

    const ATTRIBUTES = [
      ...["id", "for", "aria-labelledby", "aria-describedby", "aria-invalid", "aria-required", "aria-hidden"],
      ...["role", "aria-live", "disabled", "data-start-buttons", "data-end-buttons"],
    ]
    /** Everything of the Fields that ties their parts together, and what one sees of them. */
    const written = (page: Page) =>
      page.locator("#fields").evaluate(
        (all, attributes) =>
          [...all.querySelectorAll("*")].map((one) => {
            const { left, top, width, height } = one.getBoundingClientRect()
            const { opacity, boxShadow, color } = getComputedStyle(one)
            return [
              one.localName,
              ...attributes.map((name) => `${name}=${one.getAttribute(name)}`),
              ...[left, top, width, height].map((length) => Math.round(length * 10) / 10),
              ...[opacity, boxShadow, color],
            ].join(" ")
          }),
        ATTRIBUTES,
      )

    const input = (page: Page, id: string) => page.locator(`#${id} input`)
    const isThere = (page: Page, id: string) => input(page, id).evaluate((one) => one.matches(":focus"))

    test("is the same before its scripts and after them, with a name, a text and an error", async ({
      asleep: { page, wake },
    }) => {
      const before = await written(page)
      const tied = await page.locator("#fields").evaluate((all) =>
        [...all.querySelectorAll("[aria-labelledby]")].map((one) =>
          ["aria-labelledby", "aria-describedby"]
            .map((name) =>
              (one.getAttribute(name) ?? "")
                .split(" ")
                .filter(Boolean)
                .map((id) => document.getElementById(id)?.textContent.trim() ?? "missing")
                .join(" "),
            )
            .join(" | "),
        ),
      )
      expect(tied).toEqual([
        "Limit | $ per day Enter an amount.",
        "Own id | Help",
        "Where | ",
        "Off | Not now",
      ])
      expect(await page.locator("#where .pm-field").evaluate((one) => getComputedStyle(one).rowGap)).toBe(
        "12px",
      )
      expect(await page.locator("#off .pm-field").evaluate((one) => getComputedStyle(one).opacity)).toBe(
        "0.5",
      )
      await wake()
      expect(await written(page)).toEqual(before)
      const ids = await page.locator("[id]").evaluateAll((all) => all.map((one) => one.id))
      expect(new Set(ids).size).toBe(ids.length)
    })

    test("leads from its label to the control before its scripts, also to one with an id of its own", async ({
      asleep: { page, wake },
    }) => {
      for (const id of ["limit", "own"]) {
        await page.locator(`#${id} label`).click()
        await expect.poll(() => isThere(page, id)).toBe(true)
      }
      await page.locator("#off label").click({ force: true })
      expect(await isThere(page, "off")).toBe(false)
      await wake()
      await page.locator("#limit label").click()
      await expect.poll(() => isThere(page, "limit")).toBe(true)
    })

    test("leaves the focus on a Button that stands before the Input, which is drawn anew", async ({
      fromServer,
    }) => {
      const focus = (page: Page) =>
        page.evaluate(() => {
          const it = document.activeElement!
          const around = it.closest("#limit, #empty, #several, #texts")?.id
          return [around, it.textContent!.trim(), it.matches(":focus-visible")].join(" | ")
        })
      const places = {
        "#limit button >> nth=0": "limit | Look | true",
        "#several button >> nth=1": "several | Go on | true",
        // Nobody takes it from another control.
        "#several input": "several |  | true",
        "#input": "texts |  | true",
      }
      for (const [selector, there] of Object.entries(places)) {
        const { page, wake } = await fromServer("controls")
        await page.locator(selector).focus()
        expect(await focus(page)).toBe(there)
        await wake()
        await page.evaluate(() => new Promise(requestAnimationFrame))
        expect.soft(await focus(page), selector).toBe(there)
      }
    })

    test("leaves the focus where it is when its scripts come, and says nothing of its first error", async ({
      asleep: { page, wake },
    }) => {
      await input(page, "limit").click()
      await wake()
      expect(await isThere(page, "limit")).toBe(true)
      const regions = page.locator("body > [role=status]")
      await expect(regions).toHaveCount(1)
      // An error that is new would have been said by then.
      await page.evaluate(async () => {
        for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame)
      })
      expect(await regions.textContent()).toBe("")
    })
  })

test("a group and a Field in a form send their names, and a reset brings the first values", async ({
  open,
}) => {
  await open("fields-in-a-form", {}, async (page) => {
    const form = page.locator("form")
    const sent = () => form.evaluate((form: HTMLFormElement) => [...new FormData(form)].map(String))
    const first = ["limit,25.00", "mode,a", "on,on"]
    expect(await sent()).toEqual(first)
    await page.locator("[name=limit]").fill("7")
    await page.locator("[role=radio]").nth(1).click()
    await page.locator("[role=switch]").click()
    await draw(page)
    expect(await sent()).toEqual(["limit,7", "mode,b"])
    // A Button of the group sends no form.
    await part(page, "reset").click()
    expect(await events(page)).toEqual([["onPress"]])
    await form.evaluate((form: HTMLFormElement) => form.reset())
    await settle(page)
    expect(await sent()).toEqual(first)
    await page.locator("[name=limit]").focus()
    await page.keyboard.press("Enter")
    await draw(page)
    expect(await events(page)).toEqual([["onPress"], ["onSubmit"]])
  })
})

test("a Field looks the same in a Card, and adds no distance of its own", async ({ open }) => {
  await open("fields-in-a-card", {}, async (page) => {
    const [alone, ...inCard] = await page.locator(".pm-field").evaluateAll((all) =>
      all.map((field) =>
        [field, ...field.querySelectorAll("*")].map((one) => {
          const { color, font, letterSpacing, boxShadow, margin, gap } = getComputedStyle(one)
          const { width, height } = one.getBoundingClientRect()
          const size = [width, height].map((length) => Math.round(length * 10) / 10)
          return [color, font, letterSpacing, boxShadow, margin, gap, ...size].join("; ")
        }),
      ),
    )
    expect(inCard).toHaveLength(2)
    for (const one of inCard) expect(one).toEqual(alone)
    const [first, second] = await page.locator(".pm-card .pm-field").evaluateAll((all) =>
      all.map((one) => {
        const { top, bottom } = one.getBoundingClientRect()
        return { top, bottom }
      }),
    )
    expect(second!.top - first!.bottom).toBeCloseTo(20, 1)
  })
})

test("the texts of a Field have the colours and the sizes of the contract", async ({ open }) => {
  await open(FIELD, { with: { description: "Help" } }, async (page) => {
    const look = (name: string) => styleOf(page, name, "color", "font-size", "line-height")
    expect(await look("label")).toEqual([await colorOf(page, "foreground"), "14px", "20px"])
    expect(await look("description")).toEqual([await colorOf(page, "muted-foreground"), "12px", "16px"])
    await set(page, { error: ERROR })
    expect(await look("error")).toEqual([await colorOf(page, "destructive-text"), "12px", "16px"])
  })
})

test.describe("a list of Fields", () => {
  const LIST = "fields-in-a-list"
  const [blue, red] = [
    { id: "blue", label: "Edit blue" },
    { id: "red", label: "Edit red" },
  ]
  const at = async (page: Page, selector: string) => {
    const { x, y, width, height } = (await page.locator(selector).boundingBox())!
    return { x: x + width / 2, y: y + height / 2 }
  }

  for (const keyed of [true, false])
    test(`that is turned round while a part of one is held does nothing to another, ${keyed ? "with" : "without"} keys`, async ({
      open,
    }) => {
      const held = [
        { kind: "switch", what: "label" },
        { kind: "group", what: '[data-part="startText"]' },
        // Without a key, the application itself says that the same Button stands there still.
        ...(keyed ? [{ kind: "group", what: "button" }] : []),
      ]
      for (const { kind, what } of held)
        await open(LIST, { with: { rows: [blue, red], kind, keyed } }, async (page) => {
          const point = await at(page, `[data-part="row/blue"] ${what}`)
          await page.mouse.move(point.x, point.y)
          await page.mouse.down()
          await set(page, { rows: [red, blue] })
          await page.mouse.up()
          await draw(page)
          expect(await events(page), what).toEqual([])
          // The next press is one of its own.
          await page.mouse.click(point.x, point.y)
          await draw(page)
          expect(await events(page), what).toEqual([[what.startsWith("[") ? "onOther" : "onPress", "red"]])
        })
    })

  test("does nothing with a press that was called off once, though all is as before", async ({ open }) => {
    for (const { kind, what } of [
      { kind: "switch", what: "label" },
      { kind: "group", what: '[data-part="startText"]' },
      { kind: "group", what: "button" },
    ])
      for (const isOffFirst of [false, true])
        await open(LIST, { with: { rows: [{ ...blue, disabled: isOffFirst }], kind } }, async (page) => {
          const point = await at(page, `[data-part="row/blue"] ${what}`)
          await page.mouse.move(point.x, point.y)
          await page.mouse.down()
          if (!isOffFirst) await set(page, { rows: [{ ...blue, disabled: true }] })
          await set(page, { rows: [blue] })
          await page.mouse.up()
          await draw(page)
          expect(await events(page), `${what}, ${isOffFirst}`).toEqual([])
        })
  })

  test("takes in another Field with an error, which stands there and is not said", async ({ open }) => {
    await open(LIST, { with: { rows: [{ ...blue, label: "Name" }] } }, async (page) => {
      const rows = [
        { id: "green", label: "Name", error: ERROR },
        { ...blue, label: "Name" },
      ]
      await set(page, { rows })
      expect(await styleOf(page, "error", "opacity", "translate")).toEqual(["1", "none"])
      await settle(page)
      expect(await said(page)).toEqual([])
    })
  })
})
