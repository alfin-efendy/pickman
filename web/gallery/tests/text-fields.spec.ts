// What a case of Input and Textarea cannot say: the frame and its movement, what typing does beside an
// application that changes the text itself, forms, and how a Textarea grows. It runs in three browsers,
// because each edits a text in its own way. What only Chromium lets a test do stands in text-input.spec.ts.

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import type { Page } from "@playwright/test"

import { decode } from "../../../tools/pictures/png"
import { pixelsOf, rgbOf } from "./controls/pixels"
import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  FINGER,
  LINE_END,
  middleOf,
  mouseTo,
  optionsNow,
  set,
  settle,
  statesOf,
  styleOf,
  test,
  TEXT_END,
  wait,
  type Open,
} from "./controls/controls"
import type { InDevelopment } from "./controls/texts-in-development"
import { test as onServer } from "./gallery-server"

const BOTH = ["Input", "Textarea"] as const
const label = "Name"

const field = (page: Page, part = "control") => page.locator(`[data-part="${part}"]`).first()

/** What a text field holds, and where its caret or its selection is. */
const held = (page: Page) =>
  field(page).evaluate((element: HTMLInputElement) => {
    const { value, selectionStart, selectionEnd } = element
    return { value, from: selectionStart, to: selectionEnd }
  })

const isFocused = (page: Page, part = "control") =>
  field(page, part).evaluate((element) => document.activeElement === element)

/** A press of the mouse in the middle of a part. */
async function click(page: Page, part = "control") {
  const { x, y } = await middleOf(page, part)
  await page.mouse.click(x, y)
  await draw(page)
}

const type = async (page: Page, text: string) => {
  await page.keyboard.type(text)
  await draw(page)
}

/** Pastes a text, as from another program. A key would need the clipboard of this machine, which others use too. */
const paste = async (page: Page, text: string) => {
  const isDone = await page.evaluate((text) => document.execCommand("insertText", false, text), text)
  await draw(page)
  return isDone
}

/**
 * The frame as it is drawn: a line inside the edge and a ring right outside it. One of them is the shadow and the
 * other one the outline, and in a Textarea they have changed places.
 */
async function frameOf(page: Page, part = "control") {
  const names = ["box-shadow", "outline-style", "outline-width", "outline-offset", "outline-color"]
  const [shadow, style, width, offset, color] = (await styleOf(page, part, ...names)) as [string, ...string[]]
  const [, shade, spread, inset] = /^(.+\)) 0px 0px 0px (\S+?)px( inset)?$/.exec(shadow)!
  expect(style).toBe("solid")
  const outline = `${color} ${parseFloat(width!)}`
  // An outline inside the edge ends right at it.
  expect(parseFloat(offset!) + 0).toBe(inset ? 0 : -parseFloat(width!))
  return inset ? { line: `${shade} ${spread}`, ring: outline } : { line: outline, ring: `${shade} ${spread}` }
}

const lineIn = async (page: Page, token: string, width: number) => `${await colorOf(page, token)} ${width}`
const shadowIn = async (page: Page, token: string, width: number) =>
  `${await colorOf(page, token)} 0px 0px 0px ${width}px inset`

/** `ringWidth` of both contracts. */
const RING = 2
const NO_RING = `rgba(0, 0, 0, 0) ${RING}`
const ringIn = async (page: Page, token: string) => `${await colorOf(page, token)} ${RING}`

for (const name of BOTH) {
  test.describe(`the frame of ${name === "Input" ? "an Input" : "a Textarea"}`, () => {
    test("shows the pointer, the focus, an error, and an error with the focus", async ({ open }) => {
      await open(name, { with: { label } }, async (page) => {
        const rest = { line: await lineIn(page, "border", 1), ring: NO_RING }
        expect(await frameOf(page)).toEqual(rest)
        await mouseTo(page, await middleOf(page, "control"))
        await settle(page)
        expect(await frameOf(page)).toEqual({ line: await lineIn(page, "border-strong", 1), ring: NO_RING })
        // A press brings the line too, and the pointer still there changes nothing of it.
        await click(page)
        await settle(page)
        expect(await isFocused(page)).toBe(true)
        expect(await frameOf(page)).toEqual({ line: await lineIn(page, "ring", 2), ring: NO_RING })
        await set(page, { invalid: true })
        await settle(page)
        const ring = await ringIn(page, "destructive-tint-hover")
        expect(await frameOf(page)).toEqual({ line: await lineIn(page, "destructive-outline", 2), ring })
        await page.keyboard.press("Tab")
        await settle(page)
        expect(await isFocused(page)).toBe(false)
        expect(await frameOf(page)).toEqual({ line: await lineIn(page, "destructive-outline", 1), ring })
        await set(page, { invalid: false })
        await mouseTo(page, { x: 5, y: 5 })
        await settle(page)
        expect(await frameOf(page)).toEqual(rest)
      })
    })

    test("fades to its line and its ring, and back, in 160 ms", async ({ open }) => {
      await open(name, { with: { label } }, async (page) => {
        const rest = await frameOf(page)
        await set(page, { invalid: true })
        await wait(page, 80)
        const half = await frameOf(page)
        await wait(page, 80)
        const ended = {
          line: await lineIn(page, "destructive-outline", 1),
          ring: await ringIn(page, "destructive-tint-hover"),
        }
        expect(await frameOf(page)).toEqual(ended)
        for (const part of ["line", "ring"] as const)
          expect([rest[part], ended[part]]).not.toContain(half[part])
        await set(page, { invalid: false })
        await wait(page, 80)
        const back = await frameOf(page)
        for (const part of ["line", "ring"] as const)
          expect([rest[part], ended[part]]).not.toContain(back[part])
        await wait(page, 80)
        expect(await frameOf(page)).toEqual(rest)
      })
    })

    test("has its new width of the line at once under reduced motion, while the colour fades", async ({
      open,
    }) => {
      const group = "input-in-a-group"
      for (const it of name === "Input" ? [name, group] : [name])
        await open(it, { with: it === group ? {} : { label }, motion: "reduced" }, async (page) => {
          const part = it === group ? "other" : "control"
          /** The line in its colour, and how wide it is. */
          const line = async () => {
            const { line } = await frameOf(page, part)
            const at = line.lastIndexOf(" ")
            return { color: line.slice(0, at), width: line.slice(at + 1) }
          }
          const [rest, focus] = [await colorOf(page, "border"), await colorOf(page, "ring")]
          expect(await line()).toEqual({ color: rest, width: "1" })
          await field(page).focus()
          await wait(page, 80)
          const half = await line()
          expect(half.width).toBe("2")
          expect([rest, focus]).not.toContain(half.color)
          await wait(page, 80)
          expect(await line()).toEqual({ color: focus, width: "2" })
          await field(page).evaluate((element) => element.blur())
          await wait(page, 80)
          expect((await line()).width).toBe("1")
        })
    })

    test("shows the focus and an error by their shape where the system chooses the colours", async ({
      open,
    }) => {
      const group = "input-in-a-group"
      for (const it of name === "Input" ? [name, group] : [name]) {
        const part = it === group ? "other" : "control"
        const around = {
          with: it === group ? {} : { label },
          window: { width: 400, height: 200 },
          user: { forcedColors: "active" as const },
        }
        await open(it, around, async (page) => {
          expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true)
          const box = await boxOf(page, part)
          const strip = async (top: number, height: number) => {
            const middle = { left: box.left + box.width / 2, width: 1, top: box.top + top, height }
            const [first, ...all] = await pixelsOf(page, middle)
            // Outside the frame, where nothing is drawn.
            return all.map(({ color }) => (color.join() === first!.color.join() ? " " : "#")).join("")
          }
          /** What lies across the upper edge, from 6 outside to the end of the padding. No colour counts. */
          const edge = () => strip(-6, 18)
          const shapes: Record<string, string> = {}
          const invalid = (invalid: boolean) =>
            set(page, it === group ? { own: { invalid } } : { invalid }).then(() => settle(page))
          shapes["rest"] = await edge()
          await field(page).focus()
          await settle(page)
          shapes["focus"] = await edge()
          await invalid(true)
          shapes["error and focus"] = await edge()
          await field(page).evaluate((element) => element.blur())
          await settle(page)
          shapes["error"] = await edge()
          // Not every browser takes the shadows away by itself.
          await invalid(true)
          expect(await styleOf(page, part, "box-shadow")).toEqual(["none"])
          const lines = (state: string) => shapes[state]!.trim().split(/ +/).length
          const wide = (state: string) => shapes[state]!.trim().length
          const seen = JSON.stringify(shapes)
          expect(new Set(Object.values(shapes)).size, seen).toBe(4)
          // It is wider with the focus, and there is a second line with an error.
          expect(wide("focus"), seen).toBeGreaterThan(wide("rest"))
          expect(wide("error and focus"), seen).toBeGreaterThan(wide("error"))
          expect(["rest", "focus", "error", "error and focus"].map(lines), seen).toEqual([1, 1, 2, 2])
          // The line of the kit is at most 2 inside the edge, and the padding is empty from there on.
          for (const state of Object.keys(shapes)) expect(shapes[state]!.slice(8), state).toMatch(/^ +$/)
          if (name === "Textarea") expect((await strip(box.height - 11, 8)).trim()).toBe("")
        })
      }
    })

    test("has the colours of another mode at once", async ({ open }) => {
      await open("in-another-theme", { with: { kind: name.toLowerCase() } }, async (page) => {
        const light = await frameOf(page)
        await set(page, { mode: "dark" })
        const dark = { line: await lineIn(page, "border", 1), ring: NO_RING }
        expect(await frameOf(page)).toEqual(dark)
        expect(dark).not.toEqual(light)
      })
    })

    test("shows no pointer of a finger", async ({ open }) => {
      await open(name, { with: { label }, user: FINGER }, async (page) => {
        const { x, y } = await middleOf(page, "control")
        await page.touchscreen.tap(x, y)
        await draw(page)
        expect(await statesOf(page)).toEqual(["focus"])
      })
    })

    test("keeps the line while the user is in another window", async ({ open }) => {
      await open(name, { with: { label } }, async (page) => {
        await click(page)
        // The browser tells so when the window goes to the back, and the field stays the active one.
        await field(page).evaluate((element) => element.dispatchEvent(new FocusEvent("blur")))
        await draw(page)
        expect(await statesOf(page)).toEqual(["focus", "hover"])
      })
    })

    test("has no focus any more when it is put in elsewhere", async ({ open }) => {
      await open(name, { with: { label } }, async (page) => {
        await field(page).focus()
        await draw(page)
        expect(await statesOf(page)).toEqual(["focus"])
        await field(page).evaluate((element) => {
          const place = element.parentElement!
          element.remove()
          place.append(element)
        })
        await draw(page)
        expect(await isFocused(page)).toBe(false)
        expect(await statesOf(page)).toEqual([])
      })
    })
  })

  test.describe(`an error of ${name === "Input" ? "an Input" : "a Textarea"}`, () => {
    /** How far the control is from its place. */
    const offset = async (page: Page) => {
      const [moved] = await styleOf(page, "control", "translate")
      return moved === "none" ? 0 : parseFloat(moved!)
    }

    /** The place at each of the seven moments, 75 ms apart, from now on. */
    async function places(page: Page) {
      const seen = [await offset(page)]
      for (let moment = 1; moment < 7; moment++) {
        await wait(page, 75)
        seen.push(await offset(page))
      }
      return seen.map((place) => Math.round(place * 100) / 100)
    }

    const PLACES = [0, -6, 6, -4, 4, -2, 0]
    const STILL = PLACES.map(() => 0)

    test("moves it through the seven places in 450 ms, each time that one appears", async ({ open }) => {
      await open(name, { with: { label } }, async (page) => {
        const { left } = await boxOf(page, "control")
        await set(page, { invalid: true })
        await wait(page, 75)
        expect((await boxOf(page, "control")).left - left).toBeCloseTo(-6, 2)
        // Halfway between two places it is halfway: it goes evenly.
        await wait(page, 37.5)
        expect(await offset(page)).toBeCloseTo(0, 2)
        await settle(page)
        await set(page, { invalid: false })
        expect(await places(page)).toEqual(STILL)
        await set(page, { invalid: true })
        expect(await places(page)).toEqual(PLACES)
        await wait(page, 100)
        expect(await offset(page)).toBe(0)
      })
    })

    test("starts the movement again when a new one appears meanwhile", async ({ open }) => {
      await open(name, { with: { label, invalid: false } }, async (page) => {
        await set(page, { invalid: true })
        await wait(page, 150)
        expect(await offset(page)).toBeCloseTo(6, 2)
        await set(page, { invalid: false })
        await set(page, { invalid: true })
        expect(await places(page)).toEqual(PLACES)
      })
    })

    test("does not move one that starts with it, nor anything under reduced motion", async ({ open }) => {
      await open(name, { with: { label, invalid: true } }, async (page) =>
        expect(await places(page)).toEqual(STILL),
      )
      await open(name, { with: { label }, motion: "reduced" }, async (page) => {
        await set(page, { invalid: true })
        expect(await places(page)).toEqual(STILL)
        expect(await statesOf(page)).toEqual(["error"])
      })
    })

    test("moves it for that of a Field, and once when its own and that of the Field follow", async ({
      open,
    }) => {
      await open("in-a-field", { with: { control: name.toLowerCase() } }, async (page) => {
        await set(page, { error: true })
        expect(await places(page)).toEqual(PLACES)
        await set(page, { own: { invalid: true }, error: false })
        expect(await places(page)).toEqual(STILL)
        await set(page, { own: { invalid: true }, error: true })
        expect(await places(page)).toEqual(STILL)
      })
    })

    test("leaves the control where the application has moved it", async ({ open }) => {
      await open(name, { with: { label, style: "translate: 20px 3px" } }, async (page) => {
        await set(page, { invalid: true })
        await wait(page, 75)
        expect(await styleOf(page, "control", "translate")).toEqual(["20px 3px"])
      })
    })
  })

  test.describe(`the text of ${name === "Input" ? "an Input" : "a Textarea"}`, () => {
    const kind = name.toLowerCase()

    test("is that of the application, which hears of each change by the user once", async ({ open }) => {
      await open("rewritten", { with: { kind, text: "ab" } }, async (page) => {
        await field(page).focus()
        await page.keyboard.press(LINE_END)
        await type(page, "c")
        expect(await paste(page, "de")).toBe(true)
        await page.keyboard.press("Backspace")
        await page.keyboard.press("ControlOrMeta+z")
        await draw(page)
        const all = (await events(page)).map(([, text]) => text)
        expect(all.slice(0, 3)).toEqual(["abc", "abcde", "abcd"])
        // How much one undo takes back is up to the browser.
        expect(all.length).toBe(4)
        expect(all[3]).toBe((await held(page)).value)
        await expect(page.locator("output")).toHaveText(String(all[3]))
      })
    })

    test("is changed under the caret of the user, who hears nothing of it", async ({ open }) => {
      await open("rewritten", { with: { kind, text: "one two" } }, async (page) => {
        await field(page).focus()
        await field(page).evaluate((element: HTMLInputElement) => element.setSelectionRange(3, 3))
        await set(page, { text: "One, two and three" })
        expect(await held(page)).toEqual({ value: "One, two and three", from: 3, to: 3 })
        await field(page).evaluate((element: HTMLInputElement) => element.setSelectionRange(4, 9))
        await set(page, { text: "One two" })
        expect(await held(page)).toEqual({ value: "One two", from: 4, to: 7 })
        await set(page, { text: "On" })
        expect(await held(page)).toEqual({ value: "On", from: 2, to: 2 })
        expect(await events(page)).toEqual([])
        expect(await isFocused(page)).toBe(true)
      })
    })

    test("is changed without a caret inside a character that one sees as one", async ({ open }) => {
      // Two halves, a family of three with what joins them, and a letter with its accent behind it.
      for (const [letter, inside] of [
        ["😀", 1],
        ["👩‍👩‍👧", 3],
        ["e\u0301", 1],
      ] as const)
        await open("rewritten", { with: { kind, text: "a".repeat(1 + inside) } }, async (page) => {
          await field(page).focus()
          await page.keyboard.press(LINE_END)
          await set(page, { text: `a${letter}b` })
          expect(await held(page)).toEqual({ value: `a${letter}b`, from: 1, to: 1 })
          await type(page, "x")
          expect((await held(page)).value).toBe(`ax${letter}b`)
        })
    })

    test("is changed with a selection that begins and ends between two characters", async ({ open }) => {
      const select = (page: Page, from: number, to: number) =>
        field(page).evaluate((element: HTMLInputElement, at) => element.setSelectionRange(...at), [
          from,
          to,
        ] as const)
      await open("rewritten", { with: { kind, text: "aaaaaaaa" } }, async (page) => {
        await field(page).focus()
        // Both ends would split one, then only the second, and then none.
        for (const [from, to, first, last] of [
          [2, 5, 1, 4],
          [1, 5, 1, 4],
          [1, 6, 1, 6],
        ] as const) {
          await set(page, { text: "aaaaaaaa" })
          await select(page, from, to)
          await set(page, { text: "a😀b😀c" })
          expect(await held(page)).toEqual({ value: "a😀b😀c", from: first, to: last })
        }
      })
    })

    for (const change of [{ readOnly: true }, { disabled: true }])
      test(`is not taken back by an undo once it is ${Object.keys(change)[0]}`, async ({ open }) => {
        await open(name, { with: { label } }, async (page) => {
          await field(page).focus()
          await type(page, "one")
          await set(page, change)
          const before = await events(page)
          await page.keyboard.press("ControlOrMeta+z")
          await page.evaluate(() => document.execCommand("undo"))
          await draw(page)
          expect((await held(page)).value).toBe("one")
          expect(await events(page)).toEqual(before)
        })
      })

    test("does not take the focus when the application changes it", async ({ open }) => {
      await open("rewritten", { with: { kind, text: "one" } }, async (page) => {
        await set(page, { text: "two" })
        expect((await held(page)).value).toBe("two")
        expect(await isFocused(page)).toBe(false)
      })
    })

    test("is what the application makes of it, with the caret behind the new letter", async ({ open }) => {
      await open("rewritten", { with: { kind, how: "capitals", text: "ACE" } }, async (page) => {
        await field(page).focus()
        await field(page).evaluate((element: HTMLInputElement) => element.setSelectionRange(1, 1))
        await type(page, "b")
        expect(await held(page)).toEqual({ value: "ABCE", from: 2, to: 2 })
      })
      await open("rewritten", { with: { kind, how: "digits", text: "12" } }, async (page) => {
        await field(page).focus()
        await page.keyboard.press(LINE_END)
        // The value stays as it was, so nothing tells the control that it has to go back.
        await type(page, "a")
        expect(await held(page)).toEqual({ value: "12", from: 2, to: 2 })
        await type(page, "3")
        expect(await held(page)).toEqual({ value: "123", from: 3, to: 3 })
      })
    })

    test("is not written again while the user composes, when it is the same", async ({ open }) => {
      await open(name, { with: { label } }, async (page) => {
        const written = await field(page).evaluateHandle((element: HTMLInputElement) => {
          const all: string[] = []
          const prototype = Object.getPrototypeOf(element) as object
          const { get, set } = Object.getOwnPropertyDescriptor(prototype, "value")!
          Object.defineProperty(element, "value", {
            get: () => get!.call(element) as string,
            set: (value: string) => (all.push(value), set!.call(element, value)),
          })
          return all
        })
        await field(page).focus()
        await page.evaluate(() => {
          const element = document.activeElement as HTMLInputElement
          element.dispatchEvent(new CompositionEvent("compositionstart"))
          element.setRangeText("k")
          element.dispatchEvent(new InputEvent("input", { isComposing: true, bubbles: true }))
        })
        await draw(page)
        // The application answers with the same text.
        await set(page, { value: "k" })
        expect(await written.jsonValue()).toEqual([])
        await set(page, { value: "か" })
        expect(await written.jsonValue()).toEqual(["か"])
      })
    })

    test("can be selected and copied while it is readOnly, and stays", async ({ open, browserName }) => {
      await open(name, { with: { label, value: "one two", readOnly: true } }, async (page) => {
        const { left, top } = await boxOf(page, "control")
        await page.mouse.dblclick(left + 24, top + 20)
        const word = await held(page)
        expect([word.from, "one two".slice(0, word.to!).trim()]).toEqual([0, "one"])
        expect(await isFocused(page)).toBe(true)
        // In WebKit no key moves the caret of any field that is read only, but a press does.
        if (browserName !== "webkit") {
          await page.keyboard.press(LINE_END)
          await page.keyboard.press("Shift+ArrowLeft")
          await page.keyboard.press("ArrowLeft")
          expect(await held(page)).toEqual({ value: "one two", from: 6, to: 6 })
        }
        await page.keyboard.press("ControlOrMeta+a")
        const copied = await page.evaluate(() => {
          let text = ""
          const hear = () => (text = getSelection()!.toString())
          addEventListener("copy", hear)
          document.execCommand("copy")
          return text
        })
        expect(copied).toBe("one two")
        await page.keyboard.press("Delete")
        await type(page, "x")
        await paste(page, "y")
        await page.keyboard.press("Enter")
        await draw(page)
        expect((await held(page)).value).toBe("one two")
        expect(await events(page)).toEqual([])
      })
    })

    test("can be neither focused nor selected while it is disabled", async ({ open }) => {
      await open(name, { with: { label, value: "one two", disabled: true } }, async (page) => {
        const { left, top } = await boxOf(page, "control")
        await page.mouse.dblclick(left + 24, top + 20)
        await page.mouse.move(left + 18, top + 20)
        await page.mouse.down()
        await page.mouse.move(left + 60, top + 20, { steps: 4 })
        await page.mouse.up()
        await draw(page)
        const selected = await field(page).evaluate((element: HTMLInputElement) => ({
          onPage: getSelection()!.toString(),
          inside: element.selectionEnd! - element.selectionStart!,
        }))
        expect(selected).toEqual({ onPage: "", inside: 0 })
        expect(await isFocused(page)).toBe(false)
        expect(await statesOf(page)).toEqual(["disabled"])
        expect(await styleOf(page, "control", "opacity")).toEqual(["0.5"])
      })
    })

    test("is no longer selected once it is disabled, and nothing else on the page is touched", async ({
      open,
    }) => {
      const selected = (page: Page) => page.evaluate(() => getSelection()!.toString())
      const inside = async (page: Page) => {
        const { from, to } = await held(page)
        return to! - from!
      }
      /** What the keys copy, without the clipboard of this machine. */
      const copied = (page: Page) =>
        page.evaluate(() => {
          let text = ""
          const hear = () => (text = getSelection()!.toString())
          addEventListener("copy", hear, { once: true })
          document.execCommand("copy")
          return text
        })
      await open(name, { with: { label, value: "one two" } }, async (page) => {
        for (const isLeft of [false, true]) {
          await field(page).focus()
          await page.keyboard.press("ControlOrMeta+a")
          expect(await selected(page)).toBe("one two")
          // Chromium and Firefox keep the selection of a field that the focus has left.
          if (isLeft) await field(page).evaluate((element) => element.blur())
          await set(page, { disabled: true })
          expect([await selected(page), await inside(page), await copied(page)]).toEqual(["", 0, ""])
          expect(await isFocused(page)).toBe(false)
          await set(page, { disabled: false })
        }
        // The mouse is still down when it is disabled.
        const { left, top } = await boxOf(page, "control")
        await page.mouse.move(left + 18, top + 20)
        await page.mouse.down()
        await page.mouse.move(left + 40, top + 20, { steps: 3 })
        await set(page, { disabled: true })
        await page.mouse.move(left + 60, top + 20, { steps: 3 })
        await page.mouse.up()
        await draw(page)
        expect([await selected(page), await inside(page)]).toEqual(["", 0])
        await set(page, { disabled: false })
        // A text of the page beside it stays selected.
        await field(page).focus()
        await page.keyboard.press("ControlOrMeta+a")
        await page.evaluate(() => {
          const text = document.createElement("p")
          text.textContent = "Beside it"
          document.body.append(text)
          getSelection()!.selectAllChildren(text)
        })
        await set(page, { disabled: true })
        expect(await selected(page)).toBe("Beside it")
        expect(await isFocused(page)).toBe(false)
        expect(await events(page)).toEqual([])
      })
    })

    test("is no longer edited when it is disabled meanwhile, and has no line when it is back", async ({
      open,
    }) => {
      await open(name, { with: { label } }, async (page) => {
        await field(page).focus()
        await type(page, "a")
        await set(page, { disabled: true })
        await settle(page)
        expect(await statesOf(page)).toEqual(["disabled"])
        await page.keyboard.type("b")
        expect((await held(page)).value).toBe("a")
        await set(page, { disabled: false })
        await settle(page)
        expect(await statesOf(page)).toEqual((await isFocused(page)) ? ["focus"] : [])
      })
    })

    test("hides its placeholder as soon as there is a text, and not before", async ({ open }) => {
      await open(name, { with: { label, placeholder: "An example" } }, async (page) => {
        const isThere = () => field(page).evaluate((element) => element.matches(":placeholder-shown"))
        await field(page).focus()
        expect(await isThere()).toBe(true)
        const [color, opacity] = await field(page).evaluate((element) => {
          const style = getComputedStyle(element, "::placeholder")
          return [style.color, style.opacity]
        })
        expect(color).toBe(await colorOf(page, "muted-foreground"))
        expect(opacity).toBe("1")
        await type(page, "a")
        expect(await isThere()).toBe(false)
        await page.keyboard.press("Backspace")
        await draw(page)
        expect(await isThere()).toBe(true)
      })
    })
  })

  test(`${name} gives what it does not know to its element, and its options never`, async ({ open }) => {
    const own = {
      autocomplete: "off",
      maxlength: 3,
      spellcheck: "false",
      class: "mine",
      style: "margin-top: 3px",
    }
    await open(name, { with: { label, id: "own", readOnly: true, mono: true, ...own } }, async (page) => {
      const attributes = await field(page).evaluate((element) =>
        Object.fromEntries([...element.attributes].map(({ name, value }) => [name, value])),
      )
      expect(attributes).toMatchObject({
        id: "own",
        autocomplete: "off",
        maxlength: "3",
        spellcheck: "false",
      })
      for (const option of ["mono", "invalid", "label", "kind", "minrows"])
        expect(attributes).not.toHaveProperty(option)
      expect(attributes["class"]!.split(" ")).toContain("mine")
      expect(await styleOf(page, "control", "margin-top")).toEqual(["3px"])
    })
  })

  test(`${name} lets a phone correct prose alone, unless the application says otherwise`, async ({
    open,
  }) => {
    const helps = (page: Page) =>
      field(page).evaluate((element) =>
        ["autocapitalize", "autocorrect", "spellcheck"].map((help) => element.getAttribute(help)),
      )
    const [ALL, NONE] = [
      [null, null, null],
      ["none", "off", "false"],
    ]
    await open(name, { with: { label } }, async (page) => {
      expect(await helps(page)).toEqual(ALL)
      await set(page, { mono: true })
      expect(await helps(page)).toEqual(NONE)
      expect(await field(page).evaluate((element: HTMLInputElement) => element.spellcheck)).toBe(false)
      await set(page, { spellcheck: "true", autocapitalize: "characters" })
      expect(await helps(page)).toEqual(["characters", "off", "true"])
      await set(page, { mono: false, spellcheck: undefined, autocapitalize: undefined })
      expect(await helps(page)).toEqual(ALL)
      if (name === "Textarea") return
      for (const kind of ["email", "url", "tel", "decimal", "password", "search", "text"]) {
        await set(page, { kind })
        expect(await helps(page), kind).toEqual(kind === "search" || kind === "text" ? ALL : NONE)
      }
    })
  })

  test(`${name} is as wide as its parent allows, and 208 where that sets no limit`, async ({ open }) => {
    await open("rooms", { with: { kind: name.toLowerCase() } }, async (page) => {
      const boxes = await page
        .locator(name === "Input" ? "input" : "textarea")
        .evaluateAll((all) => all.map((one) => [one.id, Math.round(one.getBoundingClientRect().width)]))
      const button = await page.locator("#button").evaluate((one) => one.getBoundingClientRect().width)
      expect(Object.fromEntries(boxes)).toEqual({
        wide: 500,
        narrow: 120,
        "inline-block": 208,
        "max-content": 208,
        beside: Math.round(400 - button),
        "in-a-row": 150,
        "in-a-grid": 150,
        stretched: 400,
      })
      const high = await page.locator("#stretched").evaluate((one) => one.getBoundingClientRect().height)
      expect(high).toBe(name === "Input" ? 40 : 64)
    })
  })

  test(`${name} has the same widths in a browser without field-sizing, at every text size`, async ({
    open,
  }) => {
    await open("rooms", { with: { kind: name.toLowerCase() } }, async (page) => {
      const widths = async () => {
        // It is measured when its size has changed, and has another one after that.
        for (let time = 0; time < 2; time++) await draw(page)
        const fields = page.locator(name === "Input" ? "input" : "textarea")
        const all = fields.evaluateAll((all) =>
          all.map((one) => {
            const [own, room] = [one, one.parentElement!].map((box) => box.getBoundingClientRect().width)
            return [one.id, { own: Math.round(own!), room: Math.round(room!) }]
          }),
        )
        return Object.fromEntries(await all) as Record<string, { own: number; room: number }>
      }
      const scaled = (scale: number) =>
        page.evaluate((scale) => void (document.documentElement.style.fontSize = `${scale * 100}%`), scale)
      const [normal, , large] = [await widths(), await scaled(2), await widths()]
      await page.addStyleTag({ content: "input, textarea { field-sizing: fixed !important }" })
      // Those that are there already, and those that start in such a browser.
      expect(await widths()).toEqual(large)
      // One that nobody sees at its start has no width yet.
      const hide = (display: string) =>
        page.evaluate((display) => void (document.body.style.display = display), display)
      await hide("none")
      await set(page, { which: 2 })
      const styles = await page
        .locator("input, textarea")
        .evaluateAll((all) => all.map((one) => one.getAttribute("style")).join())
      expect(styles).not.toContain("NaN")
      await hide("")
      expect(await widths()).toEqual(large)
      await scaled(1)
      expect(await widths()).toEqual(normal)
      for (const all of [normal, large])
        expect([all["inline-block"], all["max-content"]]).toEqual(Array(2).fill({ own: 208, room: 208 }))
    })
  })

  test(`${name} has a text of 16 on a line of 24 for a finger, also with mono`, async ({ open }) => {
    const height = name === "Input" ? 40 : 2 * 24 + 2 * 12
    for (const mono of [false, true])
      await open(name, { with: { label, mono }, user: FINGER }, async (page) => {
        expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true)
        expect(await styleOf(page, "control", "font-size", "line-height")).toEqual(["16px", "24px"])
        expect((await boxOf(page, "control")).height).toBe(height)
      })
    await open(name, { with: { label } }, async (page) =>
      expect(await styleOf(page, "control", "font-size", "line-height")).toEqual(["14px", "20px"]),
    )
    await open(name, { with: { label, mono: true } }, async (page) =>
      expect(await styleOf(page, "control", "font-size")).toEqual(["13px"]),
    )
  })
}

test.describe("an Input", () => {
  test("takes a pasted text without its line ends", async ({ open }) => {
    await open("Input", { with: { label } }, async (page) => {
      await field(page).focus()
      await paste(page, "one\ntwo\r\nthree")
      const { value } = await held(page)
      expect(value).not.toMatch(/[\r\n]/)
      expect(value.replaceAll(" ", "")).toBe("onetwothree")
      expect(await events(page)).toEqual([["onValueChange", value]])
    })
  })

  test("shows a value with line ends without them, and tells no change of it", async ({ open }) => {
    await open("Input", { with: { label, value: "one\ntwo" } }, async (page) => {
      expect((await held(page)).value).toBe("onetwo")
      expect(await events(page)).toEqual([])
    })
  })

  const KEYBOARDS = {
    text: null,
    password: null,
    email: "email",
    url: "url",
    search: "search",
    tel: "tel",
    decimal: "decimal",
  }

  test("asks for the keyboard of its kind, and stays a text field", async ({ open }) => {
    for (const [kind, keyboard] of Object.entries(KEYBOARDS))
      await open("Input", { with: { label, kind } }, async (page) => {
        expect(await field(page).getAttribute("inputmode"), kind).toBe(keyboard)
        expect(await field(page).evaluate((element: HTMLInputElement) => element.type), kind).toBe(
          kind === "password" ? "password" : "text",
        )
        await field(page).focus()
        await type(page, "1,5")
        expect(await optionsNow(page), kind).toMatchObject({ value: "1,5" })
      })
  })

  // Without it, the key of a phone goes on to the next field, and no Enter arrives.
  test("asks for an Enter key that arrives while it has onSubmit, unless the application says otherwise", async ({
    open,
  }) => {
    const key = (page: Page, part?: string) => field(page, part).getAttribute("enterkeyhint")
    await open("Input", { with: { label } }, async (page) => {
      for (const kind of ["text", "password", "email", "url", "tel", "decimal", "search"]) {
        await set(page, { kind })
        expect(await key(page), kind).toBe(kind === "search" ? "search" : "done")
      }
      await set(page, { enterkeyhint: "send" })
      expect(await key(page)).toBe("send")
      await set(page, { enterkeyhint: undefined })
      expect(await key(page)).toBe("search")
    })
    // Neither of these two submits, so the browser decides.
    await open("texts-in-a-form", {}, async (page) => {
      expect([await key(page), await key(page, "other")]).toEqual([null, null])
    })
  })

  test("keeps its text, the focus and the selection when its kind changes, and no undo shows a password", async ({
    open,
  }) => {
    for (const [from, to] of [
      ["password", "text"],
      ["text", "password"],
      ["text", "email"],
    ])
      await open("Input", { with: { label, kind: from } }, async (page) => {
        await field(page).focus()
        await type(page, "secret")
        await field(page).evaluate((element: HTMLInputElement) => element.setSelectionRange(1, 3))
        await set(page, { kind: to })
        expect(await held(page), `${from} to ${to}`).toEqual({ value: "secret", from: 1, to: 3 })
        expect(await isFocused(page)).toBe(true)
      })
    await open("Input", { with: { label, kind: "password" } }, async (page) => {
      await field(page).focus()
      await type(page, "secret")
      await set(page, { kind: "text", value: "" })
      for (let time = 0; time < 3; time++) {
        await page.keyboard.press("ControlOrMeta+z")
        await draw(page)
        expect((await held(page)).value).toBe("")
      }
    })
  })

  test("keeps its text and the focus when a password is shown", async ({ open }) => {
    await open("Input", { with: { label, kind: "password" } }, async (page) => {
      await field(page).focus()
      await type(page, "secret")
      await set(page, { kind: "text" })
      expect((await held(page)).value).toBe("secret")
      expect(await isFocused(page)).toBe(true)
      await type(page, "s")
      expect(await optionsNow(page)).toMatchObject({ value: "secrets" })
    })
  })

  test("does not submit while a text is composed, and does so once with the next Enter", async ({ open }) => {
    await open("Input", { with: { label } }, async (page) => {
      await field(page).focus()
      const enter = (how: { keyCode: number; isComposing?: boolean; repeat?: boolean }) =>
        field(page).evaluate(
          (element, how) =>
            void element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...how })),
          how,
        )
      await enter({ isComposing: true, keyCode: 229 })
      // Safari tells of the end of the composition first, and then of the key that ended it.
      await enter({ isComposing: false, keyCode: 229 })
      expect(await events(page)).toEqual([])
      await page.keyboard.press("Enter")
      expect(await events(page)).toEqual([["onSubmit"]])
      // A key that is held down is one press.
      await enter({ repeat: true, keyCode: 13 })
      expect(await events(page)).toEqual([["onSubmit"]])
    })
  })

  test("cuts a long text at its padding, at both ends", async ({ open }) => {
    const value = "WWWWWWWWWW".repeat(8)
    await open("Input", { with: { label, value }, window: { width: 240, height: 200 } }, async (page) => {
      await page.addStyleTag({
        content: "input { color: rgb(255, 0, 0) !important; caret-color: transparent !important }",
      })
      const { left, right } = await boxOf(page, "control")
      const inked = async () => {
        const { width, height, data } = decode(await page.screenshot())
        const columns = new Set<number>()
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const at = (y * width + x) * 4
            if (data[at]! > 200 && data[at + 1]! < 120) columns.add(x)
          }
        return [Math.min(...columns), Math.max(...columns) + 1]
      }
      for (const key of ["Home", "End"]) {
        await field(page).focus()
        await page.keyboard.press(key)
        await settle(page)
        const [first, last] = await inked()
        expect(first, key).toBeGreaterThanOrEqual(left + 16 - 0.5)
        expect(last, key).toBeLessThanOrEqual(right - 16 + 0.5)
      }
    })
  })
})

test.describe("a Textarea", () => {
  const LINES = ["1", "2", "3", "4", "5", "6", "7", "8", "9"]

  /** A browser tells of a new size only when it has drawn, and the rows are counted in the frame after that. */
  const sized = async (page: Page) => {
    await settle(page)
    await draw(page)
  }

  /** A Textarea that a browser of January 2026 grows by itself, or one that it does not. */
  for (const isOld of [false, true]) {
    const how = isOld ? "in a browser that does not grow it" : "as this browser has it"

    const openIt = (open: Open, own: Record<string, unknown>, use: (page: Page) => Promise<void>) =>
      open("shown-later", { with: { own } }, async (page) => {
        if (isOld) await page.addStyleTag({ content: "textarea { field-sizing: fixed !important }" })
        await set(page, { isShown: true })
        await use(page)
      })

    test(`is two rows high, 20 higher with each line, and scrolls from the ninth on, ${how}`, async ({
      open,
    }) => {
      await openIt(open, {}, async (page) => {
        const high = async () => (await boxOf(page, "control")).height
        const at = () =>
          field(page).evaluate(({ scrollTop, scrollHeight, clientHeight }) => ({
            // A browser scrolls to the caret, which is a little lower than its line, and not to the padding of 12.
            isAtEnd: scrollTop + clientHeight >= scrollHeight - 12 - 3,
            scrolls: scrollHeight > clientHeight,
          }))
        await field(page).focus()
        expect(await high()).toBe(2 * 20 + 24)
        for (const [index, line] of LINES.entries()) {
          if (index > 0) await page.keyboard.press("Enter")
          await type(page, line)
          expect(await high(), `line ${line}`).toBe(Math.min(8, Math.max(2, index + 1)) * 20 + 24)
          expect((await at()).scrolls, `line ${line}`).toBe(index === 8)
        }
        expect((await at()).isAtEnd).toBe(true)
        await page.keyboard.press("ControlOrMeta+a")
        await page.keyboard.press("Delete")
        await draw(page)
        expect(await high()).toBe(2 * 20 + 24)
      })
    })

    test(`grows by a line that wraps, by a new width and by a larger text, ${how}`, async ({ open }) => {
      const value = "Answer in Indonesian. Say what you will change before you change it."
      await openIt(open, { value, minRows: 1 }, async (page) => {
        const rows = async () => ((await boxOf(page, "control")).height - 24) / 20
        /** What the text needs, by the letters as they stand in an element of the same width. */
        const needed = () =>
          field(page).evaluate((element: HTMLTextAreaElement) => {
            const copy = document.createElement("div")
            const { font, letterSpacing, width, paddingInline, lineHeight } = getComputedStyle(element)
            Object.assign(copy.style, { font, letterSpacing, width, paddingInline, boxSizing: "border-box" })
            Object.assign(copy.style, {
              whiteSpace: "pre-wrap",
              overflowWrap: "break-word",
              position: "absolute",
            })
            copy.textContent = element.value
            document.body.append(copy)
            const { height } = copy.getBoundingClientRect()
            copy.remove()
            return Math.round(height / parseFloat(lineHeight))
          })
        const wide = await needed()
        expect(wide).toBeGreaterThan(1)
        expect(await rows()).toBe(wide)
        await set(page, { width: 160 })
        await sized(page)
        const narrow = await needed()
        expect(narrow).toBeGreaterThan(wide)
        expect(await rows()).toBe(narrow)
        await set(page, { width: 200 })
        await sized(page)
        const plain = await needed()
        // The width stays, and the wider letters alone take another row.
        await set(page, { width: 200, own: { value, minRows: 1, mono: true } })
        const mono = await needed()
        expect(mono).toBeGreaterThan(plain)
        expect(await rows()).toBe(mono)
        await set(page, { width: 300, own: { value, minRows: 1 } })
        await page.evaluate(() => (document.documentElement.style.fontSize = "150%"))
        await sized(page)
        const large = await needed()
        expect(large).toBeGreaterThan(wide)
        expect(((await boxOf(page, "control")).height - 24) / 30).toBe(large)
      })
    })

    test(`shows no piece of a row in its padding, and scrolls with the wheel, ${how}`, async ({ open }) => {
      const value = Array(12).fill("WWWW").join("\n")
      await openIt(open, { value }, async (page) => {
        const box = await boxOf(page, "control")
        const ground = await rgbOf(page, "background")
        /** Whether a letter stands in a strip that is so far below the upper edge. The line is at most 2 wide. */
        const isInked = async (top: number, height: number) => {
          const strip = { left: box.left + 20, top: box.top + top, width: 40, height }
          return (await pixelsOf(page, strip)).some(({ color }) => color.join() !== ground.join())
        }
        const paddings = async () => [await isInked(3, 9), await isInked(box.height - 12, 9)]
        expect(box.height).toBe(8 * 20 + 24)
        expect(await isInked(12, 20)).toBe(true)
        expect(await isInked(box.height - 32, 20)).toBe(true)
        expect(await paddings()).toEqual([false, false])
        await page.mouse.move(box.left + 100, box.top + 100)
        await page.mouse.wheel(0, 30)
        const scrolled = () => field(page).evaluate((element) => element.scrollTop)
        await expect.poll(scrolled).toBeGreaterThan(0)
        await settle(page)
        expect(await paddings()).toEqual([false, false])
      })
    })

    test(`keeps to its own rows, ${how}`, async ({ open }) => {
      await openIt(open, { minRows: 4, maxRows: 5, value: LINES.join("\n") }, async (page) => {
        expect((await boxOf(page, "control")).height).toBe(5 * 20 + 24)
        await set(page, { own: { minRows: 4, maxRows: 5, value: "" } })
        expect((await boxOf(page, "control")).height).toBe(4 * 20 + 24)
        await set(page, { own: { minRows: 4, maxRows: 2, value: LINES.join("\n") } })
        expect((await boxOf(page, "control")).height).toBe(4 * 20 + 24)
      })
    })

    test(`is as high as its placeholder while it has no text, ${how}`, async ({ open }) => {
      const high = async (page: Page) => ((await boxOf(page, "control")).height - 24) / 20
      const lines = (count: number) => LINES.slice(0, count).join("\n")
      await openIt(open, { placeholder: lines(4) }, async (page) => {
        expect(await high(page)).toBe(4)
        await field(page).focus()
        await type(page, "a")
        // The text alone counts now, and that is one row of at least two.
        expect(await high(page)).toBe(2)
        await page.keyboard.press("Backspace")
        await draw(page)
        expect(await high(page)).toBe(4)
        await set(page, { own: { placeholder: lines(4), value: lines(6) } })
        expect(await high(page)).toBe(6)
        await set(page, { own: { placeholder: lines(4), value: "" } })
        expect(await high(page)).toBe(4)
        await set(page, { own: { placeholder: lines(3), value: "" } })
        expect(await high(page)).toBe(3)
        await set(page, { own: { placeholder: lines(9), value: "" } })
        expect(await high(page)).toBe(8)
        await set(page, { own: { value: "" } })
        expect(await high(page)).toBe(2)
      })
      // One line that wraps, in 300 px.
      const placeholder =
        "Answer in Indonesian. Say what you will change before you change it. Run the tests afterwards."
      await openIt(open, { placeholder }, async (page) => {
        expect(await high(page)).toBe(3)
        await set(page, { width: 600 })
        await sized(page)
        expect(await high(page)).toBe(2)
        await set(page, { width: 300 })
        await sized(page)
        expect(await high(page)).toBe(3)
      })
    })

    test(`stays within maxRows with a placeholder of any length, at every text size, ${how}`, async ({
      open,
    }) => {
      const WRAPS = "Answer in Indonesian. ".repeat(40)
      const placeholders = [9, 40].map((count) => Array(count).fill("ab").join("\n"))
      for (const scale of [1, 2])
        await openIt(open, {}, async (page) => {
          await page.evaluate((scale) => (document.documentElement.style.fontSize = `${scale * 100}%`), scale)
          await sized(page)
          for (const placeholder of [...placeholders, WRAPS]) {
            await set(page, { own: { placeholder } })
            await sized(page)
            const { height } = await boxOf(page, "control")
            expect(height, `${placeholder.length} letters at ${scale * 100}%`).toBe(8 * 20 * scale + 24)
          }
          await set(page, { own: { placeholder: WRAPS, maxRows: 3 } })
          expect((await boxOf(page, "control")).height).toBe(3 * 20 * scale + 24)
        })
    })

    test(`counts its rows again in another font of the theme, ${how}`, async ({ open }) => {
      for (const kind of ["value", "placeholder"]) {
        const own = { [kind]: "iiiiii ".repeat(16) }
        await open("in-another-theme", { with: { own } }, async (page) => {
          if (isOld) await page.addStyleTag({ content: "textarea { field-sizing: fixed !important }" })
          const high = async () => {
            await sized(page)
            return (await boxOf(page, "control")).height
          }
          /** As high as one that starts in this font. */
          const fresh = async (which: number) => {
            await set(page, { which })
            return await high()
          }
          const narrow = await fresh(2)
          await set(page, { sans: "'JetBrains Mono'" })
          const wide = await high()
          expect(wide, kind).toBeGreaterThan(narrow)
          expect(await fresh(3), kind).toBe(wide)
          await set(page, { sans: "Inter" })
          expect(await high(), kind).toBe(narrow)
        })
      }
    })

    test(`counts its rows again when its font comes late, ${how}`, async ({ open }) => {
      const file = fileURLToPath(new URL("../../svelte/src/tokens/fonts/Inter.woff2", import.meta.url))
      for (const kind of ["value", "placeholder"]) {
        const own = { [kind]: "iiiiii ".repeat(16) }
        await open("in-another-theme", { with: { own, sans: "'JetBrains Mono'" } }, async (page) => {
          if (isOld) await page.addStyleTag({ content: "textarea { field-sizing: fixed !important }" })
          let send = () => {}
          const isSent = new Promise<void>((resolve) => (send = resolve))
          await page.route("**/late.woff2", async (route) => {
            await isSent
            await route.fulfill({ contentType: "font/woff2", body: readFileSync(file) })
          })
          await page.addStyleTag({
            content: "@font-face { font-family: Late; src: url(/late.woff2); font-display: swap }",
          })
          const high = async () => {
            await sized(page)
            return (await boxOf(page, "control")).height
          }
          await set(page, { sans: "Late, 'JetBrains Mono'", which: 2 })
          const before = await high()
          send()
          await page.evaluate(() => document.fonts.ready)
          expect(await page.evaluate(() => document.fonts.check("14px Late"))).toBe(true)
          const after = await high()
          expect(after, kind).toBeLessThan(before)
          await set(page, { which: 3 })
          expect(await high(), kind).toBe(after)
        })
      }
    })

    test(`counts the rows of its placeholder again at another text size, ${how}`, async ({ open }) => {
      const own = { placeholder: "Answer in Indonesian. Say what you change." }
      await openIt(open, own, async (page) => {
        const rows = async (scale: number) => {
          await page.evaluate((scale) => (document.documentElement.style.fontSize = `${scale * 100}%`), scale)
          await sized(page)
          return ((await boxOf(page, "control")).height - 24) / (20 * scale)
        }
        expect(await rows(1)).toBe(2)
        const large = await rows(2)
        expect(large).toBeGreaterThan(2)
        await set(page, { isShown: false })
        await set(page, { isShown: true })
        expect(await rows(2)).toBe(large)
        expect(await rows(1)).toBe(2)
      })
    })

    test(`leaves the style of the application as it is when its rows are counted, ${how}`, async ({
      open,
    }) => {
      const style =
        "overflow-y: scroll; padding-block-start: 5px !important; margin-bottom: 7px; height: auto !important; min-height: 50px"
      await openIt(open, { style, placeholder: "An example" }, async (page) => {
        const own = () =>
          field(page).evaluate(({ style }) =>
            [...style]
              .filter((name) => !name.startsWith("--") && name !== "translate")
              .sort()
              .map((name) =>
                [name, style.getPropertyValue(name), style.getPropertyPriority(name)].join(" ").trim(),
              ),
          )
        const asGiven = [
          "height auto important",
          "margin-bottom 7px",
          "min-height 50px",
          "overflow-y scroll",
          "padding-block-start 5px important",
        ]
        expect(await own()).toEqual(asGiven)
        await set(page, { width: 200 })
        await sized(page)
        await field(page).focus()
        await type(page, "a")
        await page.keyboard.press("Backspace")
        await draw(page)
        expect(await own()).toEqual(asGiven)
        expect(await styleOf(page, "control", "overflow-y", "padding-top")).toEqual(["scroll", "5px"])
      })
    })

    test(`does not move the page when its rows are counted, nor when it grows at its end, ${how}`, async ({
      open,
    }) => {
      await openIt(open, { value: LINES.slice(0, 6).join("\n") }, async (page) => {
        await page.addStyleTag({ content: "body { padding-top: 1500px; height: auto }" })
        await field(page).focus()
        await page.keyboard.press(TEXT_END)
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        const before = await page.evaluate(() => scrollY)
        expect(before).toBeGreaterThan(500)
        const [top, high] = [(await boxOf(page, "control")).top, (await boxOf(page, "control")).height]
        await type(page, "a")
        expect(await page.evaluate(() => scrollY)).toBe(before)
        expect((await boxOf(page, "control")).height).toBe(high)
        await page.keyboard.press("Enter")
        await type(page, "b")
        expect((await boxOf(page, "control")).height).toBe(high + 20)
        expect((await boxOf(page, "control")).top).toBe(top)
        expect(await page.evaluate(() => scrollY)).toBe(before)
      })
    })
  }

  test("adds a line with Enter, tells it once, and goes on with Tab", async ({ open }) => {
    await open("texts-in-a-form", {}, async (page) => {
      await field(page, "other").focus()
      await page.keyboard.press(TEXT_END)
      await page.keyboard.press("Enter")
      await draw(page)
      expect(await events(page)).toEqual([["onPress", "one\ntwo\n"]])
      await page.keyboard.press("Tab")
      expect(await page.evaluate(() => document.activeElement!.textContent!.trim())).toBe("Save")
      await page.keyboard.press("Shift+Tab")
      expect(await isFocused(page, "other")).toBe(true)
      expect(await events(page)).toHaveLength(1)
    })
  })

  test("has the ring of its look file, which it draws in another way", async ({ open }) => {
    await open("Textarea", { with: { label, invalid: true } }, async (page) => {
      // What the look file alone makes of the control of a Textarea with an error.
      const plain = await page.evaluate(() => {
        const element = document.createElement("div")
        element.className = "pm-textarea-control"
        element.dataset["stateError"] = "true"
        document.body.append(element)
        const { outlineStyle, outlineColor, outlineWidth, outlineOffset } = getComputedStyle(element)
        return { outlineStyle, outlineColor, outlineWidth, outlineOffset }
      })
      // A shadow has no gap.
      expect(plain).toMatchObject({ outlineStyle: "solid", outlineOffset: "0px" })
      expect((await frameOf(page)).ring).toBe(`${plain.outlineColor} ${parseFloat(plain.outlineWidth)}`)
    })
  })

  test("takes a value with the line ends of Windows as one of its own", async ({ open }) => {
    await open("Textarea", { with: { label, value: "one\r\ntwo" } }, async (page) => {
      await field(page).focus()
      await field(page).evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(5, 5))
      await set(page, { placeholder: "An example" })
      expect(await held(page)).toEqual({ value: "one\ntwo", from: 5, to: 5 })
      expect(await events(page)).toEqual([])
    })
  })
})

test.describe("a form", () => {
  const START = { address: "harbour at example.com", notes: "one\ntwo" }

  /** What HTML sends has the line ends of Windows. */
  const sent = async (page: Page) => {
    await page.getByRole("button", { name: "Save" }).click()
    const [, all] = (await events(page)).filter(([name]) => name === "onSubmit").at(-1)!
    const texts = Object.entries(all as Record<string, string>)
    return Object.fromEntries(texts.map(([name, text]) => [name, text.replaceAll("\r\n", "\n")]))
  }
  const shown = async (page: Page) => JSON.parse(await page.locator("output").innerText()) as string[]

  test("sends their texts, also a wrong address, and a reset brings back the first ones", async ({
    open,
  }) => {
    await open("texts-in-a-form", {}, async (page) => {
      expect(await sent(page)).toEqual(START)
      await field(page).focus()
      await page.keyboard.press(LINE_END)
      await type(page, "!")
      await field(page, "other").focus()
      await page.keyboard.press(TEXT_END)
      await page.keyboard.press("Enter")
      await type(page, "3")
      const changed = { address: "harbour at example.com!", notes: "one\ntwo\n3" }
      expect(await sent(page)).toEqual(changed)
      const told = (await events(page)).length
      await click(page, "reset")
      expect(await shown(page)).toEqual(Object.values(START))
      expect((await held(page)).value).toBe(START.address)
      expect((await boxOf(page, "other")).height).toBe(64)
      // As with a control of HTML, nobody is told of a reset.
      expect((await events(page)).length).toBe(told)
      expect(await sent(page)).toEqual(START)
    })
  })

  test("is refused a reset by the application, and keeps the texts", async ({ open }) => {
    await open("texts-in-a-form", {}, async (page) => {
      await page.evaluate(() =>
        document.querySelector("form")!.addEventListener("reset", (event) => event.preventDefault()),
      )
      await field(page).focus()
      await page.keyboard.press(LINE_END)
      await type(page, "!")
      await click(page, "reset")
      expect((await shown(page))[0]).toBe(`${START.address}!`)
      expect((await held(page)).value).toBe(`${START.address}!`)
    })
  })

  test("sends nothing of one that is disabled", async ({ open }) => {
    await open("texts-in-a-form", { with: { disabled: true } }, async (page) => {
      expect(await sent(page)).toEqual({})
    })
  })
})

test.describe("an Input in an Input Group", () => {
  /** The frame belongs to the group, which stands as `other` around the Input. */
  const inside = (page: Page) =>
    styleOf(
      page,
      "control",
      "box-shadow",
      "outline-style",
      "padding-left",
      "padding-right",
      "opacity",
      "translate",
    )
  const NOTHING = ["none", "none", "0px", "0px", "1", "none"]

  test("draws no frame and no padding, and hands its focus to the group", async ({ open }) => {
    await open("input-in-a-group", {}, async (page) => {
      expect(await inside(page)).toEqual(NOTHING)
      expect(await styleOf(page, "control", "background-color")).toEqual(["rgba(0, 0, 0, 0)"])
      expect(await boxOf(page, "other")).toMatchObject({ height: 40 })
      expect(await statesOf(page, "other")).toEqual([])
      await click(page)
      await settle(page)
      expect(await isFocused(page)).toBe(true)
      expect(await inside(page)).toEqual(NOTHING)
      expect(await frameOf(page, "other")).toEqual({ line: await lineIn(page, "ring", 2), ring: NO_RING })
      // The line of the group follows the Input alone. The pointer still counts for all of it.
      await page.keyboard.press("Tab")
      await draw(page)
      expect(await isFocused(page, "reset")).toBe(true)
      expect(await statesOf(page, "other")).toEqual(["hover"])
    })
  })

  test("hands its error to the group, its own and that of a Field, and does not move itself", async ({
    open,
  }) => {
    for (const error of [{ own: { invalid: true } }, { fieldError: true }])
      await open("input-in-a-group", {}, async (page) => {
        const [frame, input] = [await boxOf(page, "other"), await boxOf(page, "control")]
        await set(page, error)
        expect(await statesOf(page, "other")).toEqual(["error"])
        await wait(page, 75)
        expect((await boxOf(page, "other")).left - frame.left).toBeCloseTo(-6, 2)
        // It moves as a part of the group, and no further.
        expect((await boxOf(page, "control")).left - input.left).toBeCloseTo(-6, 2)
        expect(await inside(page)).toEqual(NOTHING)
        expect(await field(page).getAttribute("aria-invalid")).toBe("true")
      })
  })

  test("hands `disabled` to the group, which dims once, or not at all in a Field that does", async ({
    open,
  }) => {
    await open("input-in-a-group", { with: { own: { disabled: true } } }, async (page) => {
      expect(await inside(page)).toEqual(NOTHING)
      expect(await styleOf(page, "other", "opacity")).toEqual(["0.5"])
      expect(await styleOf(page, "reset", "opacity")).toEqual(["1"])
      await click(page, "label")
      expect(await isFocused(page)).toBe(false)
      await click(page, "reset")
      expect(await events(page)).toEqual([])
    })
    await open("input-in-a-group", { with: { fieldDisabled: true } }, async (page) => {
      expect(await field(page).isDisabled()).toBe(true)
      expect(await inside(page)).toEqual(NOTHING)
      expect(await styleOf(page, "other", "opacity")).toEqual(["1"])
    })
  })

  test("gets the focus with its caret by a press on a text of the group", async ({ open }) => {
    await open("input-in-a-group", {}, async (page) => {
      await field(page).focus()
      await field(page).evaluate((element: HTMLInputElement) => element.setSelectionRange(2, 2))
      await page.keyboard.press("Tab")
      await click(page, "label")
      expect(await isFocused(page)).toBe(true)
      expect(await held(page)).toEqual({ value: "25.00", from: 2, to: 2 })
      await type(page, "9")
      expect((await held(page)).value).toBe("259.00")
    })
  })
})

test.describe("a press on a text of an Input Group", () => {
  test("leaves a caret, also when nobody was there before or all of the text was selected", async ({
    open,
  }) => {
    await open("input-in-a-group", {}, async (page) => {
      const isCaret = async () => {
        const { from, to } = await held(page)
        return (await isFocused(page)) && from === to
      }
      await click(page, "label")
      expect(await isCaret()).toBe(true)
      await page.keyboard.press("ControlOrMeta+a")
      await page.keyboard.press("Tab")
      expect(await isFocused(page)).toBe(false)
      await click(page, "label")
      expect(await isCaret()).toBe(true)
    })
  })
})

test.describe("another Input in the place of the one in a group", () => {
  const offsetOf = async (page: Page) => {
    const [moved] = await styleOf(page, "other", "translate")
    return moved === "none" ? 0 : parseFloat(moved!)
  }

  test("does not go on with the movement of the first one", async ({ open }) => {
    for (const invalid of [false, true])
      await open("input-in-a-group", {}, async (page) => {
        await set(page, { own: { invalid: true } })
        await wait(page, 75)
        expect(await offsetOf(page)).toBeCloseTo(-6, 2)
        await set(page, { which: 2, own: { invalid } })
        expect(await offsetOf(page)).toBe(0)
        await wait(page, 75)
        expect(await offsetOf(page)).toBe(0)
        expect(await statesOf(page, "other")).toEqual(invalid ? ["error"] : [])
      })
  })

  test("stands still with the error that it starts with, and moves for its next one", async ({ open }) => {
    await open("input-in-a-group", {}, async (page) => {
      await set(page, { which: 2, own: { invalid: true } })
      await wait(page, 75)
      expect(await offsetOf(page)).toBe(0)
      await set(page, { own: { invalid: false } })
      await set(page, { own: { invalid: true } })
      await wait(page, 75)
      expect(await offsetOf(page)).toBeCloseTo(-6, 2)
    })
  })
})

for (const svelte of ["newest", "oldest"] as const)
  test.describe(`a page from a server with the ${svelte} Svelte, whose scripts come late`, () => {
    test.use({ svelte })

    const look = (page: Page, id: string) =>
      page.locator(`#${id}`).evaluate((element: HTMLInputElement) => {
        const { boxShadow, outlineStyle, outlineColor, opacity } = getComputedStyle(element)
        const { width, height } = element.getBoundingClientRect()
        return { value: element.value, width, height, boxShadow, outlineStyle, outlineColor, opacity }
      })

    test("has the text, the frame, the height and the error from the start", async ({
      asleep: { page, wake },
    }) => {
      const ids = ["input", "invalid", "textarea", "group > div", "hint", "long-hint"]
      const before = await Promise.all(ids.map((id) => look(page, id)))
      expect(before[0]).toMatchObject({
        value: "Alfina",
        height: 40,
        boxShadow: await shadowIn(page, "border", 1),
      })
      expect(before[1]).toMatchObject({
        value: "-5",
        boxShadow: await shadowIn(page, "destructive-outline", 1),
        outlineColor: await colorOf(page, "destructive-tint-hover"),
      })
      // It begins with an empty line.
      expect(before[2]).toMatchObject({ value: "\none\ntwo\nthree", height: 4 * 20 + 24 })
      // The frame of a group stands before the Input that tells it all this.
      expect(before[3]).toMatchObject({
        opacity: "0.5",
        boxShadow: await shadowIn(page, "destructive-outline", 1),
      })
      // It has no text, and a placeholder of three lines.
      expect(before[4]).toMatchObject({ value: "", height: 3 * 20 + 24 })
      // One that is longer than `maxRows`.
      expect(before[5]).toMatchObject({ value: "", height: 8 * 20 + 24 })
      await wake()
      expect(await Promise.all(ids.map((id) => look(page, id)))).toEqual(before)
      expect(JSON.parse(await page.locator("#texts output").innerText())).toEqual({
        name: "Alfina",
        notes: "\none\ntwo\nthree",
        told: [],
      })
    })

    test("has the height of its lines in a browser that does not grow it, before the scripts too", async ({
      asleep: { page, wake },
    }) => {
      await page.addStyleTag({ content: "textarea { field-sizing: fixed !important }" })
      const heights = () => Promise.all(["textarea", "hint"].map(async (id) => (await look(page, id)).height))
      expect(await heights()).toEqual([4 * 20 + 24, 3 * 20 + 24])
      await wake()
      expect(await heights()).toEqual([4 * 20 + 24, 3 * 20 + 24])
    })

    test("asks for an Enter key that arrives, before its scripts too", async ({ asleep: { page, wake } }) => {
      const keys = () =>
        Promise.all(
          ["sends", "finds", "goes-on", "textarea"].map((id) =>
            page.locator(`#${id}`).getAttribute("enterkeyhint"),
          ),
        )
      expect(await keys()).toEqual(["done", "search", null, null])
      await wake()
      expect(await keys()).toEqual(["done", "search", null, null])
    })

    test("shows the focus before its scripts and after them", async ({ asleep: { page, wake } }) => {
      await page.locator("#input").click()
      const ring = async () => {
        const { outlineStyle, outlineColor } = await look(page, "input")
        return `${outlineStyle} ${outlineColor}`
      }
      await expect.poll(ring).toBe(`solid ${await colorOf(page, "ring")}`)
      await wake()
      await expect(page.locator("#input")).toHaveAttribute("data-state-focus")
      await expect
        .poll(async () => (await look(page, "input")).boxShadow)
        .toBe(await shadowIn(page, "ring", 2))
    })

    test("shows the focus before its scripts where the system chooses the colours too", async ({
      asleep: { page },
    }) => {
      await page.emulateMedia({ forcedColors: "active" })
      const width = (id: string) =>
        page.locator(`#${id}`).evaluate((element) => parseFloat(getComputedStyle(element).outlineWidth))
      for (const id of ["input", "invalid", "textarea"]) {
        const rest = await width(id)
        await page.locator(`#${id}`).focus()
        expect(await width(id), id).toBeGreaterThan(rest)
      }
    })

    test("keeps an empty line at the start, also one that ends as on an old Mac", async ({
      asleep: { page, wake },
    }) => {
      const old = page.locator("#old")
      await expect(old).toHaveValue("\nfirst\nsecond")
      await old.click()
      await page.keyboard.press(TEXT_END)
      await page.keyboard.type("!")
      await wake()
      await expect(old).toHaveValue("\nfirst\nsecond!")
      await expect(page.locator("#old-lines output")).toHaveText(JSON.stringify("\nfirst\nsecond!"))
    })

    test("keeps what the user has typed before, tells it once, and a reset brings the first text", async ({
      asleep: { page, wake },
    }) => {
      await page.locator("#input").click()
      await page.keyboard.press(LINE_END)
      await page.keyboard.type(" K")
      await page.locator("#textarea").click()
      await page.keyboard.press("ControlOrMeta+a")
      await page.keyboard.type("four")
      await wake()
      const shown = async () => JSON.parse(await page.locator("#texts output").innerText()) as unknown
      await expect(page.locator("#input")).toHaveValue("Alfina K")
      await expect(page.locator("#textarea")).toHaveValue("four")
      await expect.poll(shown).toEqual({ name: "Alfina K", notes: "four", told: ["Alfina K", "four"] })
      await page.locator("#texts button").click()
      await expect(page.locator("#input")).toHaveValue("Alfina")
      await expect(page.locator("#textarea")).toHaveValue("\none\ntwo\nthree")
      await expect
        .poll(shown)
        .toEqual({ name: "Alfina", notes: "\none\ntwo\nthree", told: ["Alfina K", "four"] })
    })
  })

test("every variable in the styles of the kit has a name that begins with --pm-", async ({ open }) => {
  await open("Textarea", { with: { label } }, async (page) => {
    const names = await page.evaluate(() => {
      // The page of the tests has styles of its own, outside of the layer of the kit.
      const all = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])
      const rules = all.filter((rule) => "name" in rule && rule.name === "pickman")
      return rules.flatMap(({ cssText }) =>
        [...cssText.matchAll(/(?<=[\s{;(])--[\w-]+/g)].map(([name]) => name),
      )
    })
    expect(names).toContain("--pm-textarea-control-line")
    expect([...new Set(names)].filter((name) => !name.startsWith("--pm-"))).toEqual([])
  })
})

onServer(
  "a text field without a name is told in development builds, and no other",
  async ({ page, gallery }) => {
    const told: string[] = []
    page.on("console", (line) => line.type() === "warning" && told.push(line.text()))
    await page.route("**/trial", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
    )
    for (const isNamed of [true, false]) {
      await page.goto(`${gallery}/trial`)
      await page.evaluate((path) => import(path), "/tests/controls/texts-in-development.ts")
      await page.evaluate((isNamed) => (window as never as InDevelopment).show(isNamed), isNamed)
      await expect(page.locator("input, textarea")).toHaveCount(isNamed ? 4 : 2)
      const unnamed = "it has no label, and no Label or Field names it."
      expect(told).toEqual(isNamed ? [] : [`pickman: Input: ${unnamed}`, `pickman: Textarea: ${unnamed}`])
    }
  },
)
