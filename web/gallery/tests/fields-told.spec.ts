// What of Input Group and Field only Chromium lets a test see: what a screen reader gets, a finger that is held
// while the page changes, and an Input in a group that the browser has filled in.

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
  set,
  settle,
  styleOf,
  test,
} from "./controls/controls"
import { timesHeard } from "./controls/heard"
import { CONTROLS, type ControlName } from "./controls/names-of-controls"
import { isLike, pixelsOf, rgbOf } from "./controls/pixels"

const FIELD = "a-field"
const GROUP = "an-input-group"

type Told = {
  role: string
  name: string
  description: string | undefined
  invalid: boolean
  required: boolean
}

/** Everything that a screen reader finds on the page with one of these roles. */
async function toldOf(page: Page, ...roles: string[]): Promise<Told[]> {
  const session = await page.context().newCDPSession(page)
  const { nodes } = await session.send("Accessibility.getFullAXTree")
  return nodes
    .filter(({ ignored, role }) => !ignored && roles.includes(String(role?.value)))
    .map((node) => {
      const state = (name: string) => node.properties?.find((one) => one.name === name)?.value.value
      return {
        role: String(node.role!.value),
        name: String(node.name?.value ?? ""),
        description: node.description?.value ? String(node.description.value) : undefined,
        invalid: state("invalid") === "true",
        required: state("required") === true,
      }
    })
}

const ROLES: { [control in ControlName]: { role: string; takesLabel: boolean } } = {
  input: { role: "textbox", takesLabel: true },
  textarea: { role: "textbox", takesLabel: true },
  "input-group": { role: "textbox", takesLabel: true },
  "radio-group": { role: "radiogroup", takesLabel: true },
  "toggle-group": { role: "radiogroup", takesLabel: true },
  checkbox: { role: "checkbox", takesLabel: false },
  switch: { role: "switch", takesLabel: false },
  toggle: { role: "button", takesLabel: false },
  button: { role: "button", takesLabel: false },
}
const LABEL = "Whose it is"

for (const control of CONTROLS) {
  const { role, takesLabel } = ROLES[control]

  test(`a ${control} is announced with ${takesLabel ? "the label of its Field" : "its own label"}, once`, async ({
    open,
  }) => {
    for (const around of [0, 1])
      await open(FIELD, { with: { label: LABEL, control, around } }, async (page) => {
        const beside = control === "input-group" ? "$ " : ""
        /** The control, and neither the Button below the Field nor that of the group. */
        const it = async () =>
          (await toldOf(page, role)).find(({ name }) => !["Elsewhere", "Reset"].includes(name))!
        const plain = {
          role,
          name: takesLabel ? LABEL : "Its own",
          description: beside.trim() || undefined,
          invalid: false,
        }
        expect(await it()).toMatchObject(plain)
        // One that keeps its own name has the label beside it as a text.
        expect(await timesHeard(page, LABEL)).toBe(1)
        await set(page, { description: "Shown to the agent.", required: true })
        expect(await it()).toMatchObject({ ...plain, description: `${beside}Shown to the agent.` })
        expect(await timesHeard(page, "Shown to the agent.")).toBe(1)
        await set(page, { error: "Enter a name." })
        expect(await it()).toMatchObject({ ...plain, invalid: true, description: `${beside}Enter a name.` })
        expect(await toldOf(page, "status")).toHaveLength(1 + 1)
        await set(page, { error: undefined, description: undefined })
        expect(await it()).toMatchObject(plain)
      })
  })
}

test("what the application says to a screen reader stays, behind what the Field says", async ({ open }) => {
  const ID = "of-the-application"
  const own = {
    "aria-describedby": ID,
    "aria-labelledby": ID,
    "aria-errormessage": ID,
    "aria-required": true,
    "aria-invalid": true,
  }
  for (const control of ["input", "textarea", "input-group", "radio-group", "toggle-group"] as const)
    await open(FIELD, { with: { control, own, description: "Help" } }, async (page) => {
      const [it] = await toldOf(page, ROLES[control].role)
      const beside = control === "input-group" ? "$ " : ""
      expect(it, control).toMatchObject({
        name: "Name Also on this device.",
        description: `${beside}Help Also on this device.`,
        invalid: true,
      })
      const element = page.locator("[data-field-control]")
      expect(await element.getAttribute("aria-errormessage"), control).toBe(ID)
      expect(await element.getAttribute("aria-required"), control).toBe("true")
      // The error of the Field takes the place of its description, and not of what the application says.
      await set(page, { error: "Enter a name.", own: { ...own, "aria-invalid": undefined } })
      expect((await toldOf(page, ROLES[control].role))[0], control).toMatchObject({
        description: `${beside}Enter a name. Also on this device.`,
        invalid: true,
      })
    })
})

test("the label is heard again by itself when no control has it any more", async ({ open }) => {
  await open(FIELD, { with: { label: LABEL, description: "Help" } }, async (page) => {
    await set(page, { control: "none" })
    expect([await timesHeard(page, LABEL), await timesHeard(page, "Help")]).toEqual([1, 1])
    expect(await page.locator("label").getAttribute("for")).toBe(null)
    await set(page, { control: "switch" })
    expect(await timesHeard(page, LABEL)).toBe(1)
    expect((await toldOf(page, "switch"))[0]!.name).toBe("Its own")
    await set(page, { control: "radio-group" })
    expect(await timesHeard(page, LABEL)).toBe(1)
    expect((await toldOf(page, "radiogroup"))[0]!.name).toBe(LABEL)
  })
})

test("both texts of a group are announced with its Input, once and whole, and with no Button", async ({
  open,
}) => {
  const end = "per day, for this project only"
  const given = { start: "$", end, room: "200px", endButtons: [{ label: "Reset" }] }
  await open(GROUP, { with: given }, async (page) => {
    expect(await toldOf(page, "textbox")).toMatchObject([{ name: "Daily limit", description: `$ ${end}` }])
    expect(await timesHeard(page, end)).toBe(1)
    const reset = (await toldOf(page, "button")).find(({ name }) => name === "Reset")
    expect(reset!.description).toBe(undefined)
  })
})

test("a Button without room for a letter keeps its whole name", async ({ open }) => {
  const endButtons = [{ label: "Replace the key" }, { label: "Wipe it" }]
  await open(GROUP, { with: { endButtons, room: "110px" } }, async (page) => {
    expect(await page.locator("[data-dots]").count()).toBe(2)
    const names = (await toldOf(page, "button")).map(({ name }) => name)
    for (const { label } of endButtons) expect(names).toContain(label)
  })
})

test.describe("a finger", () => {
  const user = FINGER
  const two = [{ label: "Save" }, { label: "Wipe" }]
  const pressed = async (page: Page) =>
    (await events(page)).flatMap(([event, what]) => (event === "onPress" ? [what] : []))
  const isFocused = (page: Page) =>
    page.locator('[data-part="control"]').evaluate((element) => element.matches(":focus"))

  test("that is held on a Button does nothing to the one that comes below it", async ({ open }) => {
    const changes = {
      "in its element": [{ startButtons: two, keyed: false }, { startButtons: [two[1]] }],
      "in its place": [{ startButtons: two }, { startButtons: [two[1]] }],
      "as it moves away": [{ endButtons: [two[0]] }, { endButtons: two }],
    } as const
    for (const [how, [before, after]] of Object.entries(changes))
      await open(GROUP, { with: before, user }, async (page) => {
        const touch = await finger(page)
        await touch.down(await middleOf(page, "button/Save"))
        await set(page, after)
        await touch.up()
        await settle(page)
        expect(await pressed(page), how).toEqual([])
        // The next tap is its own.
        await touch.down(await middleOf(page, "button/Wipe"))
        await touch.up()
        await expect.poll(() => pressed(page), how).toEqual(["Wipe"])
      })
  })

  test("that is held on a text does nothing to a Button that comes below it", async ({ open }) => {
    await open(GROUP, { with: { start: "$ of the project" }, user }, async (page) => {
      const touch = await finger(page)
      await touch.down(await middleOf(page, "startText"))
      await set(page, { start: undefined, startButtons: [{ label: "Something that is long" }] })
      await touch.up()
      await settle(page)
      expect(await pressed(page)).toEqual([])
      expect(await isFocused(page)).toBe(false)
    })
  })

  test("that is held on a Field does nothing to another one that comes below it", async ({ open }) => {
    const [blue, red] = [
      { id: "blue", label: "Edit blue" },
      { id: "red", label: "Edit red" },
    ]
    for (const keyed of [true, false])
      for (const { kind, what } of [
        { kind: "switch", what: "label" },
        { kind: "group", what: '[data-part="startText"]' },
        ...(keyed ? [{ kind: "group", what: "button" }] : []),
      ])
        await open("fields-in-a-list", { with: { rows: [blue, red], kind, keyed }, user }, async (page) => {
          const { x, y, width, height } = (await page
            .locator(`[data-part="row/blue"] ${what}`)
            .boundingBox())!
          const touch = await finger(page)
          await touch.down({ x: x + width / 2, y: y + height / 2 })
          await set(page, { rows: [red, blue] })
          await touch.up()
          await settle(page)
          expect(await events(page), `${what}, ${keyed}`).toEqual([])
          await touch.down({ x: x + width / 2, y: y + height / 2 })
          await touch.up()
          await expect.poll(async () => (await events(page)).map(([, id]) => id)).toEqual(["red"])
        })
  })

  test("that is held when the group becomes disabled does nothing", async ({ open }) => {
    await open(GROUP, { with: { endButtons: two }, user }, async (page) => {
      const touch = await finger(page)
      await touch.down(await middleOf(page, "button/Save"))
      await set(page, { own: { disabled: true } })
      await touch.up()
      await settle(page)
      expect(await pressed(page)).toEqual([])
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true)
    })
  })

  test("on a text gives the Input the focus without a loss that is told", async ({ open }) => {
    await open(GROUP, { with: { start: "$", end: "per day" }, user }, async (page) => {
      const touch = await finger(page)
      for (const name of ["startText", "endText"]) {
        await touch.down(await middleOf(page, name))
        await touch.up()
        await expect.poll(() => isFocused(page)).toBe(true)
      }
      expect(await events(page)).toEqual([["onOther", "focus"]])
    })
  })
})

test("an Input that the browser has filled in draws no box of its own in the pill", async ({ open }) => {
  for (const mode of ["light", "dark"] as const)
    await open(GROUP, { with: { start: "$", end: "per day" }, theme: { mode } }, async (page) => {
      const session = await page.context().newCDPSession(page)
      await session.send("DOM.enable")
      await session.send("CSS.enable")
      const { root } = await session.send("DOM.getDocument")
      const selector = '[data-part="control"]'
      const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector })
      await session.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["autofill"] })
      await settle(page)
      await draw(page)
      expect(await page.locator(selector).evaluate((element) => element.matches(":autofill"))).toBe(true)
      const input = await boxOf(page, "control")
      const ground = await rgbOf(page, "background")
      // Beside its text, at its right end.
      const seen = await pixelsOf(page, { left: input.right - 40, top: input.top + 4, width: 40, height: 30 })
      for (const { color } of seen) expect(isLike(color, ground, 1), `${mode}: ${color}`).toBe(true)
      // The text is there still, and in the colour of a text.
      const text = await pixelsOf(page, { left: input.left, top: input.top + 8, width: 40, height: 24 })
      const ink = await rgbOf(page, "foreground")
      expect(
        text.some(({ color }) => isLike(color, ink, 60)),
        mode,
      ).toBe(true)
      expect(await styleOf(page, "startText", "color")).toEqual([await colorOf(page, "muted-foreground")])
    })
})
