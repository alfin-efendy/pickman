// A press that was cancelled once does not come back: a control is disabled and enabled again while the user holds
// it, or was still disabled when the press began. Letting go does nothing then, and the next press counts at once.

import type { Page } from "@playwright/test"

import { draw, events, expect, finger, FINGER, mouseTo, set, settle, test } from "./controls/controls"

/** All that a press does. A link also follows its address. */
const DOES = {
  button: [["onPress", "pressed"], ["onOther"], ["onSubmit"]],
  link: [["onPress", "pressed"], ["onOther"]],
  switch: [["onPress", true], ["onOther"]],
  toggle: [["onPress", true], ["onOther"]],
  checkbox: [["onPress", true], ["onOther"]],
  "radio-group": [["onPress", "two"], ["onOther"]],
  "toggle-group": [["onPress", "two"], ["onOther"]],
  tabs: [["onPress", "two"], ["onOther"]],
  popover: [["onPress", true], ["onOther"]],
}
type Kind = keyof typeof DOES
const KINDS = Object.keys(DOES) as Kind[]

const keysOf = (kind: Kind): ("Space" | "Enter")[] => {
  if (kind === "link") return ["Enter"]
  return ["switch", "checkbox", "radio-group"].includes(kind) ? ["Space"] : ["Space", "Enter"]
}

const controlOf = (page: Page) => page.locator("fieldset [data-pressable]").last()

const isPressed = (page: Page) => controlOf(page).evaluate((it) => it.matches("[data-state-pressed]"))

async function middle(page: Page) {
  const { x, y, width, height } = (await controlOf(page).boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}

const addressOf = (page: Page) => new URL(page.url()).hash

/** Nothing has happened, and the next press of a mouse does all that a press does, once. */
async function expectOnlyTheNext(page: Page, kind: Kind, how: string) {
  await settle(page)
  expect(await events(page), how).toEqual([])
  expect(addressOf(page), how).toBe("")
  expect(await isPressed(page), how).toBe(false)
  const { x, y } = await middle(page)
  await page.mouse.click(x, y)
  await draw(page)
  expect(await events(page), `${how}, the next press`).toEqual(DOES[kind])
  if (kind === "link") expect(addressOf(page)).toBe("#two")
}

/** What stops a control for a moment. A Button that loads takes no press either. */
const stopsOf = (kind: Kind) =>
  kind === "button" || kind === "link" ? ["fieldset", "disabled", "loading"] : ["fieldset", "disabled"]

for (const kind of KINDS) {
  test(`a ${kind} that is disabled and enabled while the mouse holds it does nothing`, async ({ open }) => {
    for (const off of stopsOf(kind)) {
      await open("while-held", { with: { kind } }, async (page) => {
        const { x, y } = await middle(page)
        await mouseTo(page, { x, y })
        await page.mouse.down()
        await draw(page)
        expect(await isPressed(page)).toBe(true)
        await set(page, { [off]: true })
        await set(page, { [off]: false })
        // Nor does it look pressed, whatever the mouse does meanwhile.
        await mouseTo(page, { x: x + 1, y })
        expect.soft(await isPressed(page), off).toBe(false)
        await page.mouse.up()
        await expectOnlyTheNext(page, kind, off)
      })
      await open("while-held", { with: { kind, [off]: true } }, async (page) => {
        await mouseTo(page, await middle(page))
        await page.mouse.down()
        await set(page, { [off]: false })
        expect.soft(await isPressed(page), off).toBe(false)
        await page.mouse.up()
        await expectOnlyTheNext(page, kind, `down while ${off}`)
      })
    }
  })

  for (const key of keysOf(kind))
    test(`a ${kind} that is disabled and enabled while ${key} holds it does nothing`, async ({ open }) => {
      for (const off of stopsOf(kind))
        for (const isOffFirst of [false, true])
          await open("while-held", { with: { kind } }, async (page) => {
            const how = `${off}${isOffFirst ? ", down while it is" : ""}`
            const focus = () => controlOf(page).evaluate((it: HTMLElement) => it.focus())
            await focus()
            if (isOffFirst) await set(page, { [off]: true })
            await page.keyboard.down(key)
            await draw(page)
            // Enter presses at once, before anything is disabled.
            const before = !isOffFirst && key === "Enter" ? DOES[kind] : []
            expect(await events(page), how).toEqual(before)
            await set(page, { [off]: true })
            await set(page, { [off]: false })
            // The browser may have taken the focus, and an application gives it back.
            await focus()
            // A key that is held comes again and again.
            await page.keyboard.down(key)
            await page.keyboard.down(key)
            await page.keyboard.up(key)
            await settle(page)
            expect(await events(page), how).toEqual(before)
            await focus()
            await page.keyboard.press(key)
            await draw(page)
            const next = (await events(page)).slice(before.length)
            // A second press finds a group chosen and a popover open.
            if (before.length === 0) expect(next, `${how}, the next press`).toEqual(DOES[kind])
            else expect(next, `${how}, the next press`).toContainEqual(["onOther"])
          })
    })
}

test("a control that is disabled and enabled while a finger holds it does nothing", async ({
  open,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test hold a finger down.")
  for (const kind of KINDS)
    for (const off of stopsOf(kind))
      for (const isOffFirst of [false, true])
        await open("while-held", { with: { kind, [off]: isOffFirst }, user: FINGER }, async (page) => {
          const how = `${kind}, ${off}${isOffFirst ? ", down while it is" : ""}`
          const touch = await finger(page)
          const at = await middle(page)
          await touch.down(at)
          expect(await isPressed(page), how).toBe(!isOffFirst)
          await set(page, { [off]: true })
          await set(page, { [off]: false })
          expect.soft(await isPressed(page), how).toBe(false)
          await touch.up()
          await settle(page)
          expect.soft(await events(page), how).toEqual([])
          expect.soft(addressOf(page), how).toBe("")
          const before = (await events(page)).length
          await touch.down(at)
          await touch.up()
          await expect.poll(async () => (await events(page)).slice(before), how).toContainEqual(["onOther"])
        })
})

test("a press on the Label counts after a cancelled one on the control", async ({ open }) => {
  for (const kind of ["checkbox", "switch"] as const)
    for (const how of ["pressed", "let go beside it"])
      await open("labels", { with: { kind } }, async (page) => {
        const { x, y, width, height } = (await page.locator("[data-pressable]").boundingBox())!
        await mouseTo(page, { x: x + width / 2, y: y + height / 2 })
        await page.mouse.down()
        await set(page, { own: { disabled: true } })
        await set(page, { own: { disabled: false } })
        if (how !== "pressed") await mouseTo(page, { x: 2, y: 2 })
        await page.mouse.up()
        await draw(page)
        expect(await events(page), `${kind}, ${how}`).toEqual([])
        await page.locator("label").click()
        await draw(page)
        expect(await events(page), `${kind}, ${how}`).toEqual([["onPress", true]])
      })
})

test("a press on the Label counts right after a mouse that came from elsewhere has let go on the control", async ({
  open,
}) => {
  await open("labels", { with: { kind: "switch" } }, async (page) => {
    await set(page, { own: { disabled: true } })
    await set(page, { own: { disabled: false } })
    const { x, y, width, height } = (await page.locator("[data-pressable]").boundingBox())!
    const label = (await page.locator("label").boundingBox())!
    await page.mouse.move(2, 2)
    await page.mouse.down()
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.up()
    expect(await events(page)).toEqual([])
    await page.mouse.click(label.x + 5, label.y + label.height / 2)
    await draw(page)
    expect(await events(page)).toEqual([["onPress", true]])
  })
})

test("a script presses a control that is enabled, whatever a pointer has done, as a screen reader does", async ({
  open,
}) => {
  for (const kind of KINDS)
    await open("while-held", { with: { kind } }, async (page) => {
      const click = () => controlOf(page).evaluate((it: HTMLElement) => it.click())
      await mouseTo(page, await middle(page))
      await page.mouse.down()
      await set(page, { disabled: true })
      await click()
      expect(await events(page), kind).toEqual([])
      await set(page, { disabled: false })
      // While the cancelled press is still held.
      await click()
      await draw(page)
      expect(await events(page), kind).toEqual(DOES[kind])
      await page.mouse.up()
      await draw(page)
      expect(await events(page), kind).toEqual(DOES[kind])
      // And after it.
      await click()
      await draw(page)
      expect((await events(page)).slice(DOES[kind].length), kind).toContainEqual(["onOther"])
    })
})

test("a fieldset that is disabled and enabled in one turn cancels a press outside its first legend", async ({
  open,
}) => {
  for (const kind of ["button", "link", "switch"] as const)
    for (const inLegend of [false, true])
      await open("while-held", { with: { kind } }, async (page) => {
        const fieldset = page.locator("fieldset")
        if (inLegend)
          await fieldset.evaluate((it) => {
            const legend = document.createElement("legend")
            legend.append(...it.childNodes)
            it.append(legend)
          })
        await mouseTo(page, await middle(page))
        await page.mouse.down()
        await fieldset.evaluate((it: HTMLFieldSetElement) => {
          it.disabled = true
          it.disabled = false
        })
        await draw(page)
        expect.soft(await isPressed(page), kind).toBe(inLegend)
        await page.mouse.up()
        if (inLegend) expect(await events(page)).toEqual(DOES[kind])
        else await expectOnlyTheNext(page, kind, "one turn")
      })
})

test("a click by script on mouseup does not let a cancelled press send the form too", async ({ open }) => {
  await open("while-held", {}, async (page) => {
    await mouseTo(page, await middle(page))
    await page.mouse.down()
    await set(page, { loading: true })
    await set(page, { loading: false })
    await controlOf(page).evaluate((it: HTMLElement) => {
      it.addEventListener("mouseup", () => it.click(), { once: true })
    })
    await page.mouse.up()
    await draw(page)
    expect(await events(page)).toEqual(DOES.button)
  })
})

for (const stopped of ["pointerdown", "pointerup"])
  test(`a form that stops ${stopped} neither takes a press nor restores one`, async ({ open }) => {
    await open("while-held", {}, async (page) => {
      await page.locator("form").evaluate((form, stopped) => {
        form.addEventListener(stopped, (event) => event.stopPropagation(), { capture: true })
      }, stopped)
      await mouseTo(page, await middle(page))
      await page.mouse.down()
      await set(page, { loading: true })
      await set(page, { loading: false })
      await page.mouse.up()
      await expectOnlyTheNext(page, "button", stopped)
    })
  })

test("a cancelled press that ends elsewhere takes nothing from the next one", async ({ open }) => {
  await open("while-held", { with: { kind: "button" } }, async (page) => {
    const { x, y } = await middle(page)
    await mouseTo(page, { x, y })
    await page.mouse.down()
    await set(page, { fieldset: true })
    await mouseTo(page, { x: 2, y: 2 })
    await page.mouse.up()
    await set(page, { fieldset: false })
    await mouseTo(page, { x, y })
    await expectOnlyTheNext(page, "button", "ends elsewhere")
  })
})
