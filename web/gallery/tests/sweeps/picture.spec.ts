// What the picture of an example shows, read from the pixels of trial pages.

import type { Browser } from "@playwright/test"

import { decode } from "../../../../tools/pictures/png"
import type { Exhibit } from "./alone"
import { leftOutOf, pictureOf, type Mode } from "./picture"
import { expect, test } from "./trial/trial"

const RED = "255, 0, 0"
const GREEN = "0, 255, 0"

/** A part of one colour over the whole window. */
const sheet = (style = "") =>
  `<div data-part="control" style="position: fixed; inset: 0; background: rgb(${RED}); ${style}"></div>`

/** The same, green where the selector holds. */
const greenWhere = (selector: string) =>
  `<style>${selector} { background: rgb(${GREEN}) !important }</style>${sheet()}`

/** What the picture shows: its size, the colour of two pixels, and how many are red. */
async function look(browser: Browser, exhibit: Exhibit, mode: Mode = "light", scale?: number) {
  const picture = await pictureOf(browser, exhibit, { mode, ...(scale !== undefined && { scale }) })
  const { width, height, data } = decode(picture)
  const at = (x: number, y: number) => {
    const first = (y * width + x) * 4
    return [...data.slice(first, first + 3)].join(", ")
  }
  let red = 0
  for (let i = 0; i < data.length; i += 4) if (data[i]! > 200 && data[i + 1]! < 60 && data[i + 2]! < 60) red++
  return { size: [width, height], middle: at(width >> 1, height >> 1), corner: at(0, 0), red }
}

test.describe("the picture of an example", () => {
  test("shows it after its steps, with all motion at its end", async ({ browser, trial }) => {
    const fades = `border: 0; transition: background 400ms`
    const turns = `onclick="this.style.background = 'rgb(${GREEN})'"`
    const html = sheet(fades).replace("<div", `<button ${turns}`).replace("</div>", "</button>")
    expect((await look(browser, trial({ html, do: [{ press: "control" }] }))).middle).toBe(GREEN)
  })

  test("shows the end of a movement that a step begins", async ({ browser, trial }) => {
    const start = (root: HTMLElement) => {
      const part = root.querySelector<HTMLElement>("[data-part=control]")!
      part.onclick = () => {
        const since = performance.now()
        requestAnimationFrame(function frame(time) {
          part.style.translate = `${Math.min(1, (time - since) / 400) * 50}% 0`
          if (time - since < 400) requestAnimationFrame(frame)
        })
      }
    }
    const exhibit = trial({ html: sheet(), start, do: [{ press: "control" }] })
    expect((await look(browser, exhibit)).red).toBe(600 * 800)
  })

  test("shows it after a step that sets an option", async ({ browser, trial }) => {
    const html = greenWhere("div:has(+ [data-part=row]) [data-part=control]")
    expect((await look(browser, trial({ html }))).middle).toBe(RED)
    expect((await look(browser, trial({ html, do: [{ set: { checked: true } }] }))).corner).toBe(GREEN)
  })

  test("shows a part held down when the last step holds it", async ({ browser, trial }) => {
    const html = greenWhere("[data-part=control]:active")
    const exhibit = trial({ html, do: [{ hold: { part: "control", ms: 500 } }] })
    expect((await look(browser, exhibit)).middle).toBe(GREEN)
  })

  test("shows a part that was let go when another step follows", async ({ browser, trial }) => {
    // Only what was down once and is not any more is green.
    const html = greenWhere("[data-part=control].was-down:not(:active)")
    const start = (root: HTMLElement) => {
      const part = root.querySelector("[data-part=control]")!
      part.addEventListener("pointerdown", () => part.classList.add("was-down"))
    }
    const steps = [{ hold: { part: "control", ms: 500 } }, { wait: 10 }]
    expect((await look(browser, trial({ html, start, do: steps }))).middle).toBe(GREEN)
  })

  test("shows a part under the pointer", async ({ browser, trial }) => {
    const html = greenWhere("[data-part=control]:hover")
    expect((await look(browser, trial({ html }))).middle).toBe(RED)
    expect((await look(browser, trial({ html, do: [{ hover: "control" }] }))).middle).toBe(GREEN)
  })

  /** The sheet leaves to the right, its whole width in a second, and begins again. */
  const leaves = (root: HTMLElement) => {
    const sheet = root.querySelector<HTMLElement>("[data-part=control]")!
    const since = performance.now()
    let asked = requestAnimationFrame(function frame(time) {
      sheet.style.translate = `${(((time - since) / 1000) % 1) * 100}% 0`
      asked = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(asked)
  }

  test("shows the start of what moves for ever, also a while later", async ({ browser, trial }) => {
    const { corner, red } = await look(browser, trial({ html: sheet(), start: leaves, moves: true }))
    expect({ corner, red }).toEqual({ corner: RED, red: 1200 * 800 })
    const waits = trial({ html: sheet(), start: leaves, moves: true, do: [{ wait: 500 }] })
    // The steps of an example let time go on, and nothing else does.
    expect((await look(browser, waits)).corner).toBe("252, 252, 252")
  })

  test("shows the start of a loop of the stylesheet, and of one inside an SVG", async ({
    browser,
    trial,
  }) => {
    // Red covers the window at their start alone.
    const slides = `<style>@keyframes slide { from { translate: 0 } to { translate: 100% } }</style>${sheet("translate: 50%; animation: slide 1s linear infinite")}`
    const turns = `<style>@keyframes turn { from { background: rgb(${RED}) } to { background: rgb(${GREEN}) } }</style>${sheet("background: silver; animation: turn 1s linear infinite")}`
    const drawing = `<svg data-part="control" width="1200" height="800" style="position: fixed; inset: 0" fill="silver"><rect width="1200" height="800"><animate attributeName="fill" values="rgb(${RED}); rgb(${GREEN})" keyTimes="0; 0.001" calcMode="discrete" dur="1s" repeatCount="indefinite" /></rect></svg>`
    for (const html of [slides, turns, drawing])
      for (const steps of [[], [{ wait: 500 }]])
        expect((await look(browser, trial({ html, moves: true, do: steps }))).red, html).toBe(1200 * 800)
  })

  test("shows the end of a movement inside an SVG that has one", async ({ browser, trial }) => {
    const mark = (end: string) =>
      `<svg data-part="control" width="1200" height="800" style="position: fixed; inset: 0" fill="silver"><rect width="1200" height="800"><animate attributeName="fill" values="rgb(${GREEN}); rgb(${RED})" keyTimes="0; 0.9" calcMode="discrete" ${end} fill="freeze" /></rect></svg>`
    for (const end of ['dur="60s"', 'dur="20s" repeatCount="3"'])
      expect((await look(browser, trial({ html: mark(end) }))).red, end).toBe(1200 * 800)
  })

  test("is made of what moves for ever where nobody sees it", async ({ browser, trial }) => {
    const start = (root: HTMLElement) =>
      void root.querySelector("i")!.animate({ opacity: [0, 1] }, { duration: 1000, iterations: Infinity })
    const html = `${sheet()}<i style="display: none">Loading</i>`
    expect((await look(browser, trial({ html, start, moves: true }))).red).toBe(1200 * 800)
  })

  test("is not made of what moves for ever and does not say so", async ({ browser, trial }) => {
    const exhibit = trial({ html: sheet(), start: leaves })
    await expect(pictureOf(browser, exhibit, { mode: "light" })).rejects.toThrow("something still moves")
  })

  test("is not made of what breaks down", async ({ browser, trial }) => {
    const start = () => {
      throw new Error("no such thing")
    }
    await expect(pictureOf(browser, trial({ start }), { mode: "light" })).rejects.toThrow("no such thing")
  })

  test("is not made when a step sets an option of what is written by hand", async ({ browser, trial }) => {
    const exhibit = trial({ html: sheet(), do: [{ set: { checked: true } }], isByHand: true })
    await expect(pictureOf(browser, exhibit, { mode: "light" })).rejects.toThrow("written by hand")
  })

  test("is as large as the window: 1200 by 800, or its own", async ({ browser, trial }) => {
    const html = greenWhere("@media (width < 640px) { [data-part=control]").replace("</style>", "}</style>")
    expect(await look(browser, trial({ html }))).toMatchObject({ size: [1200, 800], middle: RED })
    const own = (width: number) => look(browser, trial({ html, window: { width, height: 300 } }))
    expect(await own(639)).toMatchObject({ size: [639, 300], middle: GREEN })
    expect(await own(640)).toMatchObject({ size: [640, 300], middle: RED })
  })

  test("shows it in a column of 720, 32 from the sides and 16 in a window of less than 640", async ({
    browser,
    trial,
  }) => {
    const html = sheet("position: static; height: 1px")
    for (const [width, column] of [
      [1200, 720],
      [784, 720],
      [700, 636],
      [640, 576],
      [639, 607],
    ] as const) {
      const { red } = await look(browser, trial({ html, window: { width, height: 100 } }))
      expect(red, `in a window of ${width}`).toBe(column)
    }
  })

  test("is not made of what is larger than its window, also when only a step makes it so", async ({
    browser,
    trial,
  }) => {
    const window = { width: 400, height: 300 }
    const box = (style: string) => `<div style="width: 100px; height: 100px; ${style}"></div>`
    const start = (root: HTMLElement) => {
      const [button, box] = root.children as unknown as HTMLElement[]
      button!.onclick = () => (box!.style.height = "340px")
    }
    const opens = {
      html: `<button data-part="control" style="display: block; height: 20px"></button>${box("")}`,
      start,
    }
    for (const [exhibit, fault] of [
      [trial({ html: box("height: 301px"), window }), "it is 1 px higher than its window"],
      [trial({ html: box("width: 500px"), window }), "it is 116 px wider than its window"],
      [trial({ ...opens, window, do: [{ press: "control" }] }), "it is 60 px higher than its window"],
    ] as const) {
      expect(await leftOutOf(browser, exhibit)).toEqual([fault])
      await expect(pictureOf(browser, exhibit, { mode: "light" })).rejects.toThrow(fault)
    }
    for (const exhibit of [trial({ html: box("height: 300px"), window }), trial({ ...opens, window })]) {
      expect(await leftOutOf(browser, exhibit)).toEqual([])
      expect(await look(browser, exhibit)).toMatchObject({ size: [400, 300] })
    }
  })

  test("has as many pixels as were asked for", async ({ browser, trial }) => {
    const exhibit = trial({ html: sheet("right: 50%"), window: { width: 40, height: 20 } })
    expect(await look(browser, exhibit, "light", 2)).toMatchObject({ size: [80, 40], red: 40 * 40 })
  })

  test("has the text size of the example", async ({ browser, trial }) => {
    const html = sheet("inset: 0 auto auto 0; width: 2rem; height: 1rem")
    expect((await look(browser, trial({ html }))).red).toBe(32 * 16)
    expect((await look(browser, trial({ html, textScale: 2 }))).red).toBe(64 * 32)
  })

  test("shows the example and nothing else on the page of the theme", async ({ browser, trial }) => {
    const exhibit = trial({ html: sheet("position: static; width: 10px; height: 10px") })
    for (const [mode, page] of [
      ["light", "252, 252, 252"],
      ["dark", "21, 21, 21"],
    ] as const) {
      const { data } = decode(await pictureOf(browser, exhibit, { mode }))
      const colors = new Map<string, number>()
      for (let i = 0; i < data.length; i += 4) {
        const color = data.slice(i, i + 3).join(", ")
        colors.set(color, (colors.get(color) ?? 0) + 1)
      }
      expect(Object.fromEntries(colors)).toEqual({ [page]: 1200 * 800 - 100, [RED]: 100 })
    }
  })

  test("has the letters of the kit", async ({ browser, trial }) => {
    const text = (family: string) => {
      const html = `<p style="font-family: ${family}">Save changes 0189</p>`
      return pictureOf(browser, trial({ html }), { mode: "light" })
    }
    const kit = await text("var(--pm-text-family-sans)")
    // The list of the kit ends in another font than this one, so both show Inter or differ.
    expect(kit).toEqual(await text("Inter, serif"))
    expect(kit).not.toEqual(await text("serif"))
    expect(kit).not.toEqual(await text("sans-serif"))
  })

  test("does not show the caret of a text field", async ({ browser, trial }) => {
    const field = `<input data-part="control" value="x" style="caret-color: rgb(${RED}); font-size: 40px" />`
    expect((await look(browser, trial({ html: field, do: [{ focus: "control" }] }))).red).toBe(0)
  })
})
