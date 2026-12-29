// What a Field around a control changes in it. Field itself comes later, so the page sets the scope.

import type { Page } from "@playwright/test"

import { colorOf, events, expect, middleOf, set, settle, statesOf, styleOf, test } from "./controls/controls"

/** What a screen reader gets of the control, as Chromium hands it out. */
async function told(page: Page) {
  const session = await page.context().newCDPSession(page)
  const { nodes } = await session.send("Accessibility.getFullAXTree")
  const node = nodes.find(({ role }) => ["switch", "button"].includes(String(role?.value)))!
  const state = (name: string) => node.properties?.find((one) => one.name === name)?.value.value
  const element = page.locator("[data-pressable]")
  return {
    role: node.role?.value,
    name: node.name?.value,
    description: node.description?.value || undefined,
    invalid: state("invalid") === "true",
    // Chromium keeps this one of a switch and of a button to itself here.
    required: (await element.getAttribute("aria-required")) === "true",
    disabled: state("disabled") === true,
  }
}

const everything = { description: true, error: true, required: true, disabled: true }

test("a Switch keeps its own label, and is announced with the rest", async ({ open }) => {
  await open("in-a-field", {}, async (page) => {
    const plain = { role: "switch", name: "Reduce motion", invalid: false, required: false, disabled: false }
    expect(await told(page)).toEqual({ ...plain, description: undefined })
    await set(page, { description: true })
    expect(await told(page)).toEqual({ ...plain, description: "Nothing glides or grows." })
    await set(page, everything)
    expect(await told(page)).toEqual({
      ...plain,
      description: "Turn this on.",
      invalid: true,
      required: true,
      disabled: true,
    })
    await set(page, { error: false, required: false, disabled: false })
    expect(await told(page)).toEqual({ ...plain, description: "Nothing glides or grows." })
  })
})

test("a Button keeps its own label too, because its name holds the text that it shows", async ({ open }) => {
  await open("in-a-field", { with: { control: "button", ...everything } }, async (page) => {
    expect(await told(page)).toMatchObject({
      role: "button",
      name: "Choose a folder",
      description: "Turn this on.",
      invalid: true,
      disabled: true,
    })
  })
})

test("a Button is never announced as required, which only a control with a value can be", async ({
  open,
}) => {
  const required = (page: Page) => page.locator("[data-pressable]").getAttribute("aria-required")
  for (const own of [{}, { href: "#folders" }])
    await open("in-a-field", { with: { control: "button", required: true, own } }, async (page) => {
      expect(await required(page)).toBe(null)
    })
  await open("in-a-field", { with: { required: true } }, async (page) => {
    expect(await required(page)).toBe("true")
  })
})

test("a description of the application is announced behind that of the Field", async ({ open }) => {
  const own = { "aria-describedby": "of-the-application" }
  for (const control of ["switch", "button"])
    await open("in-a-field", { with: { control, description: true, own } }, async (page) => {
      expect((await told(page)).description).toBe("Nothing glides or grows. Also on this device.")
      await set(page, { description: false })
      expect((await told(page)).description).toBe("Also on this device.")
    })
})

test("an error does not change the look of a Switch", async ({ open }) => {
  await open("in-a-field", {}, async (page) => {
    const look = async () => [
      ...(await styleOf(page, "track", "background-color", "box-shadow", "outline-style", "opacity")),
      ...(await styleOf(page, "thumb", "background-color")),
    ]
    const before = await look()
    expect(before[0]).toBe(await colorOf(page, "primary-fill"))
    await set(page, { error: true })
    await settle(page)
    expect(await look()).toEqual(before)
  })
})

/** What a screen reader gets of a choice in a Field. */
async function toldOf(page: Page, asked: string) {
  const session = await page.context().newCDPSession(page)
  const { nodes } = await session.send("Accessibility.getFullAXTree")
  const node = nodes.find(({ role, ignored }) => !ignored && role?.value === asked)!
  const state = (name: string) => node.properties?.find((one) => one.name === name)?.value.value
  return {
    name: node.name?.value,
    description: node.description?.value || undefined,
    invalid: state("invalid") === "true",
    disabled: state("disabled") === true,
  }
}

/** Those that stand in a Field like a Switch, with the part that is dimmed and the name they have there. */
const CHOICES = [
  { control: "toggle", role: "button", name: "Reduce motion", dimmed: "control", drawn: "control" },
  { control: "toggle-group", role: "radiogroup", name: "Motion", dimmed: "list", drawn: "item/less" },
  { control: "checkbox", role: "checkbox", name: "Reduce motion", dimmed: "row", drawn: "square" },
  { control: "radio-group", role: "radiogroup", name: "Motion", dimmed: "list", drawn: "ring/less" },
] as const

for (const { control, role, name, dimmed, drawn } of CHOICES) {
  const isNamedByTheField = name === "Motion"

  test(`a ${control} ${isNamedByTheField ? "takes the label of the Field" : "keeps its own label"}, and is announced with the rest`, async ({
    open,
  }) => {
    await open("in-a-field", { with: { control } }, async (page) => {
      const plain = { name, description: undefined, invalid: false, disabled: false }
      expect(await toldOf(page, role)).toEqual(plain)
      await set(page, { description: true })
      expect(await toldOf(page, role)).toEqual({ ...plain, description: "Nothing glides or grows." })
      await set(page, everything)
      expect(await toldOf(page, role)).toEqual({
        name,
        description: "Turn this on.",
        invalid: true,
        disabled: true,
      })
      // ARIA knows no button that is required.
      expect(await page.locator("[aria-required=true]").count()).toBe(control === "toggle" ? 0 : 1)
    })
  })

  test(`a ${control} that the Field disables answers nothing, and only the Field dims it`, async ({
    open,
  }) => {
    await open("in-a-field", { with: { control, disabled: true, own: { disabled: true } } }, async (page) => {
      const { x, y } = await middleOf(page, drawn)
      await page.mouse.click(x, y)
      await page.keyboard.press("Tab")
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
      expect(await styleOf(page, dimmed, "opacity")).toEqual(["1"])
      await set(page, { disabled: false })
      expect(await styleOf(page, dimmed, "opacity")).toEqual(["0.5"])
    })
  })
}

test("an error shows on a Checkbox and on every ring, and not on a Toggle or a Toggle Group", async ({
  open,
}) => {
  const lines = (page: Page) =>
    page
      .locator(".pm-checkbox-square, .pm-radio-group-ring")
      .evaluateAll((all) => all.map((one) => getComputedStyle(one).boxShadow))
  for (const [control, count] of [
    ["checkbox", 1],
    ["radio-group", 2],
  ] as const)
    await open("in-a-field", { with: { control, error: true } }, async (page) => {
      const line = `${await colorOf(page, "destructive-outline")} 0px 0px 0px 2px inset`
      expect(await lines(page)).toEqual(Array(count).fill(line))
    })
  for (const [control, ...parts] of [
    ["toggle", "control", "label"],
    ["toggle-group", "list", "item/less", "item/more", "pill"],
  ] as const)
    await open("in-a-field", { with: { control } }, async (page) => {
      const look = () =>
        Promise.all(
          parts.map((part) =>
            styleOf(page, part, "background-color", "box-shadow", "color", "outline-style"),
          ),
        )
      const before = await look()
      await set(page, { error: true })
      await settle(page)
      expect(await look()).toEqual(before)
    })
})

test("a control that the Field disables answers nothing, and leaves it to the Field to dim it", async ({
  open,
}) => {
  for (const [control, part] of [
    ["switch", "track"],
    ["button", "control"],
  ] as const)
    await open("in-a-field", { with: { control, disabled: true } }, async (page) => {
      const { x, y } = await middleOf(page, part)
      await page.mouse.click(x, y)
      await page.keyboard.press("Tab")
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
      expect(await events(page)).toEqual([])
      expect(await statesOf(page, part)).toEqual([])
      expect(await styleOf(page, part, "opacity")).toEqual(["1"])
      // Also when it is disabled itself: the Field dims all that stands in it.
      await set(page, { own: { disabled: true } })
      expect(await styleOf(page, part, "opacity")).toEqual(["1"])
      await set(page, { disabled: false })
      expect(await styleOf(page, part, "opacity")).toEqual(["0.5"])
    })
})

test("the label of the Field leads to the control, and `id` of the application comes first", async ({
  open,
}) => {
  await open("in-a-field", {}, async (page) => {
    await page.locator("#the-label").click()
    expect(await page.evaluate(() => document.activeElement?.role)).toBe("switch")
    await set(page, { own: { id: "mine" } })
    expect(await page.getByRole("switch").getAttribute("id")).toBe("mine")
  })
})
