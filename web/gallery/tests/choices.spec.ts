// What a case cannot say of a Checkbox, a Radio Group and a Label: how the mark and the dot move, what a
// press on the row does, what they send in a form, and what a Label gives to its control.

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
  styleOf,
  test,
  wait,
} from "./controls/controls"
import { timesHeard } from "./controls/heard"

const label = "Read files"
const items = [
  { value: "quick", label: "Quick" },
  { value: "balanced", label: "Balanced" },
  { value: "thorough", label: "Thorough" },
]
const speed = { label: "Speed", items, value: "quick" }

/** What is drawn of a control: the square or the ring, which shrinks alone. */
const drawn = (page: Page, part: string) => page.locator(`[data-part="${part}"] > [class*="pm-"]`).first()

const drawnStyle = (page: Page, part: string, ...names: string[]) =>
  drawn(page, part).evaluate((element, names) => {
    const style = getComputedStyle(element)
    return names.map((name) => style.getPropertyValue(name))
  }, names)

/** The mark: its opacity, its scale, and how much of it is drawn. */
const markNow = (page: Page) =>
  page.locator("[data-part=square]").evaluate((square) => {
    const mark = square.querySelector("svg")
    if (!mark) return null
    const { opacity, scale } = getComputedStyle(mark)
    const path = mark.querySelector("path")
    const share = path ? parseFloat(path.getAttribute("stroke-dasharray") ?? "1") : 0
    return { opacity: Number(opacity), scale: scale === "none" ? 1 : Number(scale), share }
  })

const on = (from: number, to: number, share: number) => from + (to - from) * curveAt(curves.out, share)

const press = async (page: Page, part: string) => {
  const { x, y } = await middleOf(page, part)
  await page.mouse.click(x, y)
  await draw(page)
}

test.describe("the mark of a Checkbox", () => {
  test("enters in 160 ms, and draws itself in 300 ms after 40", async ({ open }) => {
    await open("Checkbox", { with: { label } }, async (page) => {
      expect(await markNow(page)).toBe(null)
      await press(page, "square")
      expect(await markNow(page)).toEqual({ opacity: 0, scale: 0.5, share: 0 })
      await wait(page, 40)
      const early = (await markNow(page))!
      expect(early.opacity).toBeCloseTo(on(0, 1, 40 / 160), 2)
      expect(early.scale).toBeCloseTo(on(0.5, 1, 40 / 160), 2)
      expect(early.share).toBeCloseTo(0, 6)
      await wait(page, 120)
      const whole = (await markNow(page))!
      expect(whole).toMatchObject({ opacity: 1, scale: 1 })
      expect(whole.share).toBeCloseTo(on(0, 1, 120 / 300), 2)
      await wait(page, 100)
      expect((await markNow(page))!.share).toBeCloseTo(on(0, 1, 220 / 300), 2)
      await wait(page, 80)
      expect(await markNow(page)).toEqual({ opacity: 1, scale: 1, share: 1 })
    })
  })

  test("leaves in 160 ms with its opacity and its scale, in its colour", async ({ open }) => {
    await open("Checkbox", { with: { label, checked: true } }, async (page) => {
      expect(await markNow(page)).toEqual({ opacity: 1, scale: 1, share: 1 })
      await press(page, "square")
      expect(await markNow(page)).toEqual({ opacity: 1, scale: 1, share: 1 })
      await wait(page, 40)
      const there = (await markNow(page))!
      expect(there.opacity).toBeCloseTo(on(1, 0, 40 / 160), 2)
      expect(there.scale).toBeCloseTo(on(1, 0.5, 40 / 160), 2)
      expect(await styleOf(page, "mark", "stroke")).toEqual([await colorOf(page, "primary-on")])
      await wait(page, 120)
      expect(await markNow(page)).toBe(null)
    })
  })

  test("only fades under reduced motion, in and out", async ({ open }) => {
    await open("Checkbox", { with: { label }, motion: "reduced" }, async (page) => {
      await press(page, "square")
      expect(await markNow(page)).toEqual({ opacity: 0, scale: 1, share: 1 })
      await wait(page, 80)
      const half = (await markNow(page))!
      expect(half.opacity).toBeCloseTo(on(0, 1, 0.5), 2)
      await settle(page)
      await press(page, "square")
      await wait(page, 80)
      expect((await markNow(page))!.opacity).toBeCloseTo(on(1, 0, 0.5), 2)
      await settle(page)
      expect(await markNow(page)).toBe(null)
    })
  })

  test("has the colour primary.on and the size and line of the contract", async ({ open }) => {
    for (const given of [{ checked: true }, { mixed: true }, { checked: true, mixed: true }])
      await open("Checkbox", { with: { label, ...given } }, async (page) => {
        expect(await styleOf(page, "mark", "stroke", "stroke-width", "width", "height")).toEqual([
          await colorOf(page, "primary-on"),
          "1.75px",
          "12px",
          "12px",
        ])
        const [box, square] = [await middleOf(page, "mark"), await middleOf(page, "square")]
        expect(box).toEqual(square)
      })
  })

  test("is a line 8 long while the box is mixed, also when it is checked", async ({ open }) => {
    const shape = (page: Page) =>
      page.locator("[data-part=mark] path").evaluate((path: SVGPathElement) => {
        const { width, height } = path.getBBox()
        return { width, height }
      })
    for (const checked of [false, true])
      await open("Checkbox", { with: { label, checked, mixed: true } }, async (page) => {
        expect(await shape(page)).toEqual({ width: 8, height: 0 })
        await press(page, "square")
        await settle(page)
        expect((await shape(page)).height).toBeGreaterThan(5)
        expect(await optionsNow(page)).toMatchObject({ checked: true, mixed: false })
      })
  })
})

test("the square fades to its new colours in 160 ms", async ({ open }) => {
  await open("Checkbox", { with: { label } }, async (page) => {
    await press(page, "square")
    const fill = async () => (await drawnStyle(page, "square", "background-color"))[0]
    await wait(page, 80)
    expect(["rgba(0, 0, 0, 0)", await colorOf(page, "primary-fill")]).not.toContain(await fill())
    await wait(page, 80)
    expect(await fill()).toBe(await colorOf(page, "primary-fill"))
  })
})

test.describe("the row of a choice", () => {
  const description = "Only inside the project folder."

  test("is all of it the press area, of which only the square or the ring shrinks to 0.92", async ({
    open,
  }) => {
    const described = items.map((item) => ({ ...item, description }))
    for (const [name, part, row, options] of [
      ["Checkbox", "square", "row", { label, description }],
      ["RadioGroup", "ring/balanced", "item/balanced", { ...speed, items: described }],
    ] as const)
      await open(name, { with: options }, async (page) => {
        const { right, bottom } = await boxOf(page, row)
        // In the last corner of the description.
        await mouseTo(page, { x: right - 2, y: bottom - 2 })
        await page.mouse.down()
        await settle(page)
        expect(await drawnStyle(page, part, "scale", "outline-style")).toEqual(["0.92", "none"])
        expect(await styleOf(page, row, "scale", "outline-style")).toEqual(["none", "none"])
        expect(await boxOf(page, part)).toMatchObject({ width: 20, height: 20 })
        await page.mouse.up()
        await settle(page)
        expect(await events(page)).toHaveLength(1)
        expect(await drawnStyle(page, part, "scale")).toEqual(["1"])
      })
  })

  test("shows the focus line around the square or the ring", async ({ open }) => {
    for (const [name, part, options] of [
      ["Checkbox", "square", { label }],
      ["RadioGroup", "ring/quick", speed],
    ] as const)
      await open(name, { with: options }, async (page) => {
        await page.keyboard.press("Tab")
        await draw(page)
        const ring = await colorOf(page, "ring")
        expect(
          await drawnStyle(page, part, "outline-style", "outline-width", "outline-offset", "outline-color"),
        ).toEqual(["solid", "2px", "2px", ring])
        expect(await styleOf(page, part, "outline-style")).toEqual(["none"])
      })
  })

  test("centres the square or the ring on the first line of the label, at any text size", async ({
    open,
  }) => {
    const long = "Run commands without asking first, in every project on this device and in all others"
    for (const textScale of [1, 2])
      for (const [name, part, text, options] of [
        ["Checkbox", "square", "label", { label: long }],
        ["RadioGroup", "ring/one", "label/one", { label: "One", items: [{ value: "one", label: long }] }],
      ] as const)
        await open(name, { with: options, textScale, window: { width: 320, height: 600 } }, async (page) => {
          const label = await boxOf(page, text)
          const line = 20 * textScale
          expect(label.height).toBeGreaterThanOrEqual(line * 2)
          expect((await middleOf(page, part)).y).toBeCloseTo(label.top + line / 2, 1)
          expect(label.left - (await boxOf(page, part)).right).toBeCloseTo(12, 1)
        })
  })

  test("hides only the label with `labelHidden`, and not the description", async ({ open }) => {
    for (const textScale of [1, 2])
      await open("Checkbox", { with: { label, description, labelHidden: true }, textScale }, async (page) => {
        await expect(page.getByText(description, { exact: true })).toBeVisible()
        expect(await page.locator("[data-part=label]").count()).toBe(0)
        const checkbox = page.getByRole("checkbox", { name: label, exact: true })
        await expect(checkbox).toHaveAccessibleDescription(description)
        expect([await timesHeard(page, label), await timesHeard(page, description)]).toEqual([1, 1])
        // Its first line stands in the middle of the square, 12 beside it.
        const [square, below] = [await boxOf(page, "square"), await boxOf(page, "description")]
        expect(below.top + below.height / 2).toBeCloseTo(square.top + 10, 1)
        expect(below.left - square.right).toBeCloseTo(12, 1)
        expect((await boxOf(page, "row")).height).toBeCloseTo(Math.max(20, below.height), 1)
        const { x, y } = await middleOf(page, "description")
        await page.mouse.click(x, y)
        expect(await events(page)).toEqual([["onCheckedChange", true]])
      })
  })

  test("is read once, each label and each description", async ({ open }) => {
    await open("Checkbox", { with: { label, description } }, async (page) => {
      await expect(page.getByRole("checkbox", { name: label, exact: true })).toHaveAccessibleDescription(
        description,
      )
      expect([await timesHeard(page, label), await timesHeard(page, description)]).toEqual([1, 1])
    })
    const described = items.map((item) => ({ ...item, description: `This is ${item.value}.` }))
    await open("RadioGroup", { with: { ...speed, items: described } }, async (page) => {
      for (const { label, description } of described) {
        await expect(page.getByRole("radio", { name: label, exact: true })).toHaveAccessibleDescription(
          description,
        )
        expect([await timesHeard(page, label), await timesHeard(page, description)], label).toEqual([1, 1])
      }
    })
  })

  test("is no larger than its texts, or than the square where the label is hidden", async ({ open }) => {
    await open("Checkbox", { with: { label, description } }, async (page) => {
      const [label, below] = [await boxOf(page, "label"), await boxOf(page, "description")]
      expect(below.top - label.bottom).toBeCloseTo(2, 1)
      expect((await boxOf(page, "row")).height).toBeCloseTo(below.bottom - label.top, 1)
    })
    await open("Checkbox", { with: { label, labelHidden: true }, textScale: 2 }, async (page) => {
      expect(await boxOf(page, "row")).toMatchObject({ width: 20, height: 20 })
      // 24 by 24 can be pressed.
      const { left, top } = await boxOf(page, "square")
      await page.mouse.click(left - 1, top - 1)
      expect(await events(page)).toHaveLength(1)
    })
  })
})

test("an error gives the line its colour and leaves the fill", async ({ open }) => {
  await open("Checkbox", { with: { label, checked: true, invalid: true } }, async (page) => {
    const [fill, line] = await drawnStyle(page, "square", "background-color", "box-shadow")
    expect(fill).toBe(await colorOf(page, "primary-fill"))
    expect(line).toBe(`${await colorOf(page, "destructive-outline")} 0px 0px 0px 2px inset`)
  })
  await open("RadioGroup", { with: { ...speed, invalid: true } }, async (page) => {
    for (const { value } of items)
      expect(await drawnStyle(page, `ring/${value}`, "box-shadow")).toEqual([
        `${await colorOf(page, "destructive-outline")} 0px 0px 0px 2px inset`,
      ])
  })
})

test("Space and the arrow keys do not scroll the page", async ({ open }) => {
  for (const [name, options] of [
    ["Checkbox", { label }],
    ["RadioGroup", speed],
  ] as const)
    await open(name, { with: options }, async (page) => {
      await page.evaluate(() => (document.body.style.minHeight = "3000px"))
      await page.keyboard.press("Tab")
      // WebKit goes to what has the focus only with the next key.
      await page.evaluate(() => document.activeElement!.scrollIntoView({ block: "center" }))
      const before = await page.evaluate(() => scrollY)
      await page.keyboard.press("Space")
      if (name === "RadioGroup") await page.keyboard.press("ArrowDown")
      await settle(page)
      expect(await page.evaluate(() => scrollY)).toBe(before)
      expect(await events(page)).toHaveLength(1)
    })
})

test.describe("the dot of a Radio Group", () => {
  const dots = (page: Page) =>
    page.locator("[data-part=dot]").evaluateAll((all) =>
      all.map((dot) => {
        const { left, top, width, height } = dot.getBoundingClientRect()
        return { x: left + width / 2, y: top + height / 2, width }
      }),
    )

  test("glides from one ring to the other on `glide`", async ({ open }) => {
    await open("RadioGroup", { with: speed }, async (page) => {
      const [from, to] = [await middleOf(page, "ring/quick"), await middleOf(page, "ring/thorough")]
      expect(await dots(page)).toEqual([{ ...from, width: 8 }])
      await press(page, "ring/thorough")
      expect((await dots(page))[0]!.y).toBeCloseTo(from.y, 1)
      for (const at of [60, 120, 180]) {
        await wait(page, 60)
        const [dot, ...others] = await dots(page)
        expect(others).toEqual([])
        const there = springAt(springs.glide, { position: from.y, target: to.y, speed: 0 }, at).position
        expect(dot!.y, `after ${at} ms`).toBeCloseTo(there, 1)
        expect(dot!.x).toBeCloseTo(to.x, 1)
        expect(dot!.width).toBe(8)
      }
      await settle(page)
      expect(await dots(page)).toEqual([{ ...to, width: 8 }])
    })
  })

  test("appears at its ring with a scale from 0.5 when it is the first one", async ({ open }) => {
    await open("RadioGroup", { with: { ...speed, value: null } }, async (page) => {
      expect(await dots(page)).toEqual([])
      await press(page, "ring/balanced")
      const at = await middleOf(page, "ring/balanced")
      expect(await dots(page)).toEqual([{ ...at, width: 4 }])
      await wait(page, 80)
      const [half] = await dots(page)
      expect(half!.width).toBeCloseTo(8 * on(0.5, 1, 0.5), 1)
      expect(half!.y).toBeCloseTo(at.y, 1)
      await wait(page, 80)
      expect(await dots(page)).toEqual([{ ...at, width: 8 }])
    })
  })

  test("is at the new ring at once under reduced motion", async ({ open }) => {
    await open("RadioGroup", { with: speed, motion: "reduced" }, async (page) => {
      await set(page, { value: "thorough" })
      expect(await dots(page)).toEqual([{ ...(await middleOf(page, "ring/thorough")), width: 8 }])
    })
  })
})

test("Home and End choose the first and the last radio, and Tab comes back to the chosen one", async ({
  open,
}) => {
  await open("RadioGroup", { with: speed }, async (page) => {
    await page.keyboard.press("Tab")
    await page.keyboard.press("End")
    await page.keyboard.press("Home")
    await page.keyboard.press("End")
    expect(await events(page)).toEqual([
      ["onValueChange", "thorough"],
      ["onValueChange", "quick"],
      ["onValueChange", "thorough"],
    ])
    await set(page, { value: "balanced" })
    const order = () =>
      page.getByRole("radio").evaluateAll((all) => all.map((one) => (one as HTMLElement).tabIndex))
    // While the focus is inside, Tab leaves from there.
    expect(await order()).toEqual([-1, -1, 0])
    await page.evaluate(() => (document.activeElement as HTMLElement).blur())
    await draw(page)
    expect(await order()).toEqual([-1, 0, -1])
  })
})

test.describe("a disabled choice is dimmed once", () => {
  const opacities = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-part]")]
        .filter((part) => getComputedStyle(part).opacity !== "1")
        .map((part) => [part.dataset["part"], getComputedStyle(part).opacity]),
    )

  test("as a whole", async ({ open }) => {
    const off = items.map((item) => ({ ...item, disabled: item.value === "quick" }))
    for (const [name, options, dimmed] of [
      ["Checkbox", { label, description: "Below", checked: true, disabled: true }, "row"],
      ["RadioGroup", { ...speed, items: off, disabled: true }, "list"],
      ["RadioGroup", { ...speed, items: off }, "item/quick"],
      // The dot and the pill of a chosen entry with it.
      ["RadioGroup", { ...speed, items: off, value: "quick" }, "item/quick"],
      ["ToggleGroup", { ...speed, items: off, value: "quick" }, "item/quick"],
      ["Tabs", { ...speed, items: off, value: "quick" }, "tab/quick"],
      ["ToggleGroup", { ...speed, items: off, disabled: true }, "list"],
      ["ToggleGroup", { ...speed, items: off }, "item/quick"],
    ] as const)
      await open(name, { with: options }, async (page) => {
        expect(await opacities(page), `${name} ${dimmed}`).toEqual([[dimmed, "0.5"]])
      })
  })
})

test("a fieldset that is disabled leaves no hover and no press, and each control in it is dimmed once", async ({
  open,
}) => {
  /** What is dimmed. A tab is so for itself, because Tabs have no state of their own for it. */
  const DIMMED = {
    "toggle-group": ["list"],
    tabs: ["tab/one", "tab/two"],
    "radio-group": ["list"],
    checkbox: ["row"],
    toggle: ["control"],
    button: ["control"],
    link: ["control"],
    switch: ["track"],
  }
  for (const [kind, dimmed] of Object.entries(DIMMED))
    await open("in-a-fieldset", { with: { kind } }, async (page) => {
      const look = () =>
        page.evaluate(() => {
          const parts = [...document.querySelectorAll<HTMLElement>("fieldset [data-part]")]
          const nameOf = (part: HTMLElement) => part.dataset["part"]
          return {
            dimmed: parts.filter((part) => getComputedStyle(part).opacity === "0.5").map(nameOf),
            active: parts
              .filter((part) => part.matches("[data-state-hover], [data-state-pressed]"))
              .map(nameOf),
            shrunk: [...document.querySelectorAll("fieldset *")].filter(
              (one) => !["none", "1"].includes(getComputedStyle(one).scale),
            ).length,
          }
        })
      const control = page.locator("fieldset [data-pressable]").last()
      const box = (await control.boundingBox())!
      await mouseTo(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
      await page.mouse.down()
      await settle(page)
      expect((await look()).active.length, kind).toBeGreaterThan(0)
      expect((await look()).dimmed, kind).toEqual([])
      // Under the finger, and for a pointer that comes later.
      await set(page, { fieldset: true })
      await settle(page)
      expect(await look(), `${kind}, held`).toEqual({ dimmed, active: [], shrunk: 0 })
      await page.mouse.up()
      await mouseTo(page, { x: 1, y: 1 })
      await mouseTo(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
      await page.mouse.down()
      await settle(page)
      expect(await look(), kind).toEqual({ dimmed, active: [], shrunk: 0 })
      await page.mouse.up()
      expect(await events(page)).toEqual([])
      await set(page, { fieldset: false })
      await settle(page)
      expect((await look()).dimmed, kind).toEqual([])
      // It takes a press again. Tabs and Toggle Group have chosen this one, or not.
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
      await draw(page)
      expect(await events(page), kind).toHaveLength(1)
      // Disabled by itself too, it is not dimmed twice.
      await set(page, { fieldset: true, disabled: true })
      await settle(page)
      expect((await look()).dimmed, kind).toEqual(dimmed)
    })
})

test("what stands in the legend of a disabled fieldset is not disabled", async ({ open }) => {
  for (const [kind, dimmed, pressed, told] of [
    ["checkbox", "row", "square", true],
    ["button", "control", "control", "pressed"],
    ["link", "control", "control", "pressed"],
    ["switch", "track", "track", true],
  ] as const)
    await open("in-a-fieldset", { with: { kind, fieldset: true, isInLegend: true } }, async (page) => {
      expect(await styleOf(page, dimmed, "opacity"), kind).toEqual(["1"])
      await press(page, pressed)
      expect(await events(page), kind).toEqual([["onPress", told]])
    })
})

test("a disabled fieldset leaves only its current first legend alone", async ({ open }) => {
  await open(
    "in-a-fieldset",
    { with: { kind: "checkbox", fieldset: true, isInLegend: true } },
    async (page) => {
      const fieldset = page.locator("fieldset")
      await fieldset.evaluate((one) => one.prepend(document.createElement("legend")))
      await settle(page)
      expect(await styleOf(page, "row", "opacity")).toEqual(["0.5"])
      await fieldset.evaluate((one) => one.firstElementChild!.remove())
      await settle(page)
      expect(await styleOf(page, "row", "opacity")).toEqual(["1"])
      await press(page, "square")
      expect(await events(page)).toEqual([["onPress", true]])
    },
  )
})

test.describe("choices in a form", () => {
  const send = async (page: Page) => {
    await page.getByRole("button", { name: "Save" }).click()
    return (await events(page)).at(-1)
  }

  test("send the value of a checked box and of the chosen radio, and a reset brings back the start", async ({
    open,
  }) => {
    await open("choices-in-a-form", {}, async (page) => {
      const start = ["onSubmit", { write: "on", where: "project" }]
      expect(await send(page)).toEqual(start)
      await page.getByRole("checkbox", { name: "Read files" }).click()
      await page.getByRole("checkbox", { name: "Write files" }).click()
      await page.getByRole("checkbox", { name: "Write files" }).click()
      await page.getByRole("radio", { name: "Everywhere" }).click()
      expect(await send(page)).toEqual(["onSubmit", { read: "files", where: "everywhere" }])
      const before = await events(page)
      expect(before.filter(([name]) => name === "onPress").map(([, value]) => value)).toEqual([
        true,
        false,
        false,
        "everywhere",
      ])
      // The user has changed none of them, so nobody is told.
      await press(page, "reset")
      await settle(page)
      expect(await events(page)).toEqual(before)
      expect(await send(page)).toEqual(start)
      await expect(page.getByRole("checkbox", { name: "Write files" })).toHaveAttribute(
        "aria-checked",
        "mixed",
      )
      await expect(page.getByRole("radio", { name: "This project" })).toBeChecked()
    })
  })

  test("send nothing while they are disabled", async ({ open }) => {
    await open("choices-in-a-form", { with: { disabled: true } }, async (page) => {
      expect(await send(page)).toEqual(["onSubmit", {}])
    })
  })
})

test.describe("a Label", () => {
  const focused = (page: Page) =>
    page.evaluate(() => ({
      role: document.activeElement?.role ?? null,
      name: document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim(),
    }))

  for (const [kind, role] of [
    ["switch", "switch"],
    ["checkbox", "checkbox"],
  ] as const)
    test(`gives a ${kind} the focus and changes it once`, async ({ open }) => {
      await open("labels", { with: { kind } }, async (page) => {
        await press(page, "other")
        expect(await events(page)).toEqual([["onPress", true]])
        expect((await focused(page)).role).toBe(role)
      })
    })

  test("gives the focus to the chosen entry of a group, and changes nothing", async ({ open }) => {
    for (const kind of ["radio-group", "toggle-group"])
      await open("labels", { with: { kind } }, async (page) => {
        await press(page, "other")
        expect(await focused(page), kind).toEqual({
          role: "radio",
          name: expect.stringContaining("Balanced"),
        })
        expect(await events(page)).toEqual([])
        // The focus came from a press.
        expect(await page.locator("[data-state-focus]").count()).toBe(0)
      })
    await open("labels", { with: { kind: "radio-group", own: { value: null } } }, async (page) => {
      await press(page, "other")
      expect((await focused(page)).name).toContain("Quick")
      expect(await events(page)).toEqual([])
    })
  })

  test("only gives the focus to a Toggle and to a Button", async ({ open }) => {
    for (const kind of ["toggle", "button"])
      await open("labels", { with: { kind } }, async (page) => {
        await press(page, "other")
        expect((await focused(page)).role, kind).toBe(null)
        expect(await page.evaluate(() => document.activeElement?.id)).toBe("it")
        expect(await events(page)).toEqual([])
        expect(await page.locator("[data-state-focus]").count()).toBe(0)
      })
  })

  test("gives its text to the control as its name, and without it the control has its own", async ({
    open,
  }) => {
    for (const [kind, role] of [
      ["switch", "switch"],
      ["checkbox", "checkbox"],
      ["radio-group", "radiogroup"],
      ["toggle-group", "radiogroup"],
    ] as const) {
      await open("labels", { with: { kind } }, async (page) => {
        await expect(page.getByRole(role, { name: "Named by the Label", exact: true })).toHaveCount(1)
        await set(page, { isNamed: false })
        await expect(page.getByRole(role, { name: "Its own label", exact: true })).toHaveCount(1)
      })
    }
  })

  test("of a disabled control does nothing", async ({ open }) => {
    for (const kind of ["checkbox", "radio-group"])
      await open("labels", { with: { kind, own: { disabled: true } } }, async (page) => {
        await press(page, "other")
        expect((await focused(page)).role).toBe(null)
        expect(await events(page)).toEqual([])
      })
  })
})

test("a Checkbox and a radio hand on what they do not know to their outermost element", async ({ open }) => {
  await open("Checkbox", { with: { label, id: "it", class: "mine", title: "Now" } }, async (page) => {
    expect(await page.locator("#it").getAttribute("role")).toBe("checkbox")
    const row = page.locator("[title=Now]")
    expect((await row.getAttribute("class"))!.split(" ")).toEqual(
      expect.arrayContaining(["mine", "pm-checkbox", "pm-checkbox-row"]),
    )
  })
})
