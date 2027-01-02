// What of Input and Textarea only Chromium lets a test see: what a screen reader gets, a real composition of
// an input method, a real paste, a drag, and a field that the browser has filled in.

import type { Page } from "@playwright/test"

import { alphaToByte, contrast, over, type Rgb } from "../../svelte/src/behavior/accent"
import { pixelsOf, rgbOf } from "./controls/pixels"
import { contracts, kitBundle } from "./runner/kit-test"
import { withStage } from "./runner/runner"
import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  LINE_END,
  set,
  settle,
  styleOf,
  test,
} from "./controls/controls"

const field = (page: Page) => page.locator('[data-part="control"]')

/** What a screen reader gets of the text field on the page. */
async function told(page: Page) {
  const session = await page.context().newCDPSession(page)
  const { nodes } = await session.send("Accessibility.getFullAXTree")
  const all = nodes.filter(({ ignored, role }) => !ignored && role?.value === "textbox")
  expect(all).toHaveLength(1)
  const state = (name: string) => all[0]!.properties?.find((one) => one.name === name)?.value.value
  return {
    name: all[0]!.name?.value,
    description: all[0]!.description?.value || undefined,
    invalid: state("invalid") === "true",
    required: state("required") === true,
    disabled: state("disabled") === true,
    isMultiline: state("multiline") === true,
  }
}

for (const control of ["input", "textarea"]) {
  test(`a Field gives a ${control} its label, its texts, its error and its states`, async ({ open }) => {
    await open("in-a-field", { with: { control } }, async (page) => {
      const plain = {
        name: "Motion",
        description: undefined,
        invalid: false,
        required: false,
        disabled: false,
        isMultiline: control === "textarea",
      }
      expect(await told(page)).toEqual(plain)
      await set(page, { description: true, required: true })
      expect(await told(page)).toEqual({ ...plain, description: "Nothing glides or grows.", required: true })
      await set(page, { error: true, disabled: true })
      expect(await told(page)).toEqual({
        ...plain,
        description: "Turn this on.",
        invalid: true,
        required: true,
        disabled: true,
      })
      await settle(page)
      // The Field dims all that stands in it, so its control does not.
      expect(await styleOf(page, "control", "opacity")).toEqual(["1"])
      const ring = control === "input" ? "outline-color" : "box-shadow"
      const [drawn] = await styleOf(page, "control", ring)
      expect(drawn).toContain(await colorOf(page, "destructive-tint-hover"))
      expect(await field(page).isDisabled()).toBe(true)
      await set(page, {
        disabled: false,
        own: { "aria-describedby": "of-the-application", label: "Its own" },
      })
      // The label that one sees is the name.
      expect(await told(page)).toMatchObject({
        name: "Motion",
        description: "Turn this on. Also on this device.",
      })
    })
  })

  test(`the label of a Field leads to a ${control}`, async ({ open }) => {
    await open("in-a-field", { with: { control } }, async (page) => {
      const { x, y } = (await page.locator("#the-label").boundingBox())!
      const isFocused = () => field(page).evaluate((element) => document.activeElement === element)
      await page.mouse.click(x + 5, y + 5)
      expect(await isFocused()).toBe(true)
      await page.keyboard.press("Tab")
      await set(page, { disabled: true })
      await page.mouse.click(x + 5, y + 5)
      expect(await isFocused()).toBe(false)
    })
  })
}

test("the placeholder is not the name, and the texts of a group come before that of a Field", async ({
  open,
}) => {
  await open("Input", { with: { label: "Your own colour", placeholder: "#0285f7" } }, async (page) => {
    expect((await told(page)).name).toBe("Your own colour")
  })
  await open("input-in-a-group", { with: { fieldError: true } }, async (page) => {
    expect((await told(page)).description).toBe("$ Enter an amount.")
  })
})

/** What an input method does: a text in work, the key that ends it, and the text that it leaves. */
async function inputMethod(page: Page) {
  const session = await page.context().newCDPSession(page)
  return {
    compose: async (text: string) => {
      const at = text.length
      await session.send("Input.imeSetComposition", { text, selectionStart: at, selectionEnd: at })
      await draw(page)
    },
    enter: () =>
      session.send("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Enter",
        code: "Enter",
        windowsVirtualKeyCode: 229,
      }),
    commit: async (text: string) => {
      await session.send("Input.insertText", { text })
      await draw(page)
    },
  }
}

test("the Enter that ends a composition adds no line to a Textarea, and the next one does", async ({
  open,
}) => {
  await open("Textarea", { with: { label: "Notes" } }, async (page) => {
    await field(page).focus()
    const method = await inputMethod(page)
    await method.compose("か")
    await method.enter()
    await method.commit("か")
    expect(await field(page).inputValue()).toBe("か")
    await page.keyboard.press("Enter")
    await draw(page)
    expect(await field(page).inputValue()).toBe("か\n")
  })
})

test("another text of the application during a composition is whole, and submits nothing", async ({
  open,
}) => {
  await open("Input", { with: { label: "Name", value: "ab" } }, async (page) => {
    await field(page).focus()
    await page.keyboard.press(LINE_END)
    const method = await inputMethod(page)
    await method.compose("か")
    await set(page, { value: "a😀" })
    await draw(page)
    expect(await field(page).inputValue()).toBe("a😀")
    await method.enter()
    expect((await events(page)).filter(([name]) => name === "onSubmit")).toEqual([])
    await page.keyboard.type("x")
    await draw(page)
    expect(await field(page).inputValue()).toBe("a😀x")
    await page.keyboard.press("Enter")
    expect((await events(page)).filter(([name]) => name === "onSubmit")).toEqual([["onSubmit"]])
  })
})

test("a composition tells its text as it goes, and its Enter submits nothing", async ({ open }) => {
  await open("Input", { with: { label: "Name" } }, async (page) => {
    await field(page).focus()
    const session = await page.context().newCDPSession(page)
    const compose = async (text: string) => {
      await session.send("Input.imeSetComposition", {
        text,
        selectionStart: text.length,
        selectionEnd: text.length,
      })
      await draw(page)
    }
    await compose("k")
    await compose("か")
    // The key goes to the input method, and the browser tells the page this number instead of its own.
    await session.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown",
      key: "Enter",
      code: "Enter",
      windowsVirtualKeyCode: 229,
    })
    await session.send("Input.insertText", { text: "か" })
    await draw(page)
    const changes = [
      ["onValueChange", "k"],
      ["onValueChange", "か"],
    ]
    expect(await events(page)).toEqual(changes)
    await page.keyboard.press("Enter")
    expect(await events(page)).toEqual([...changes, ["onSubmit"]])
  })
})

test("a text of several lines that is pasted into an Input is told once, and so is one that is cut", async ({
  open,
}) => {
  await open("texts-in-a-form", {}, async (page) => {
    const notes = page.locator("textarea")
    await notes.focus()
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.press("ControlOrMeta+x")
    await draw(page)
    expect(await events(page)).toEqual([["onPress", ""]])
    await field(page).first().focus()
    await page.keyboard.press("ControlOrMeta+a")
    await page.keyboard.press("ControlOrMeta+v")
    await draw(page)
    // Chromium puts a space in the place of a line end.
    expect(await events(page)).toEqual([
      ["onPress", ""],
      ["onPress", "one two"],
    ])
    expect(await field(page).first().inputValue()).toBe("one two")
  })
})

test("a field that the browser has filled in keeps its frame, and its text can be read", async ({ open }) => {
  const parse = (color: string): Rgb => {
    const [r = 0, g = 0, b = 0, alpha = 1] = color.match(/[\d.]+/g)!.map(Number)
    return { r, g, b, a: alphaToByte(alpha) }
  }
  for (const mode of ["light", "dark"] as const)
    for (const name of ["Input", "Textarea"])
      await open(name, { with: { label: "Name", value: "Alfina" }, theme: { mode } }, async (page) => {
        const line = await styleOf(page, "control", "box-shadow", "outline", "border-radius")
        const session = await page.context().newCDPSession(page)
        await session.send("DOM.enable")
        await session.send("CSS.enable")
        const { root } = await session.send("DOM.getDocument")
        const selector = '[data-part="control"]'
        const { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector })
        await session.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["autofill"] })
        await settle(page)
        expect(await field(page).evaluate((element) => element.matches(":autofill"))).toBe(true)
        expect(await styleOf(page, "control", "box-shadow", "outline", "border-radius")).toEqual(line)
        const colors = ["color", "caret-color", "-webkit-text-fill-color", "background-color"]
        const [text, caret, letters, ground] = await styleOf(page, "control", ...colors)
        expect([caret, letters]).toEqual([text, text])
        const on = over(parse(ground!), parse(await colorOf(page, "background")))
        expect(contrast(parse(text!), on), `${name} in ${mode}`).toBeGreaterThan(4.5)
      })
})

test("a text that is dragged to another place in the field is told", async ({ open }) => {
  await open("Input", { with: { label: "Name", value: "WWWW ii" } }, async (page) => {
    const { left, right, top } = await boxOf(page, "control")
    await page.mouse.dblclick(left + 30, top + 20)
    await page.mouse.move(left + 30, top + 20)
    await page.mouse.down()
    // On a Mac, Chromium drags a text only once the mouse has rested on it, and else selects.
    await page.waitForTimeout(200)
    await page.mouse.move(left + 60, top + 20, { steps: 5 })
    await page.mouse.move(right - 20, top + 20, { steps: 5 })
    await page.mouse.up()
    await draw(page)
    const texts = (await events(page)).map(([, text]) => String(text))
    // Taken away there, and put in here.
    expect(texts.at(-1)).toMatch(/^ ?ii ?WWWW ?$/)
    expect(await field(page).inputValue()).toBe(texts.at(-1))
    expect(new Set(texts).size).toBe(texts.length)
  })
})

test("a Textarea that scrolls keeps its whole line, beside a scroll bar that takes room", async ({
  playwright,
}) => {
  // Playwright hides them, as Windows and Linux do not.
  const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] })
  const contract = contracts.find(({ name }) => name === "Textarea")!
  const asked = { bundle: await kitBundle(), contract, component: "textarea" }
  const value = "1\n2\n3\n4\n5\n6\n7\n8\n9"
  await withStage(browser, asked, { with: { label: "Notes", value, invalid: true } }, async (page) => {
    const { offset, client } = await field(page).evaluate((element: HTMLTextAreaElement) => ({
      offset: element.offsetWidth,
      client: element.clientWidth,
    }))
    expect(offset - client).toBeGreaterThan(5)
    const { right, top, height } = await boxOf(page, "control")
    // Below the thumb, on the last px of the frame.
    const [line] = await pixelsOf(page, { left: right - 1, top: top + height - 40, width: 1, height: 1 })
    expect(line!.color).toEqual(await rgbOf(page, "destructive-outline"))
  })
  await browser.close()
})
