// Trial pages for the sweep of text at 200%. Each that has to fail is right at the usual size.

import type { Browser } from "@playwright/test"

import { COMPONENTS } from "../../../../tools/contracts/names"
import type { Exhibit } from "./alone"
import { cutsOf } from "./text"
import { ONE_LINE as MAY_END_EARLY, SEVERAL_LINES } from "./texts"
import { clips, holds, lies, row } from "./trial/pill"
import { expect, test } from "./trial/trial"

/** What is wrong at 200%, once nothing is wrong at 100%. */
async function atTwice(browser: Browser, exhibit: Exhibit): Promise<string[]> {
  expect(await cutsOf(browser, exhibit, 1), "at the usual size").toEqual([])
  return await cutsOf(browser, exhibit)
}

const LONG = "Reconnect automatically"
const ONE_LINE = "overflow: hidden; white-space: nowrap"
const ELLIPSIS = `${ONE_LINE}; text-overflow: ellipsis`

/** A text with room for its usual size and not for twice as much. */
const tight = (style: string, attributes = "") =>
  `<div ${attributes} style="font-size: 1rem; width: 200px; ${style}">${LONG}</div>`

/** Four tabs in a row that scrolls. At 200% they are wider than it. */
const tabs = (style: string, attributes = "") => {
  const names = ["General", "Model", "Permissions", "Commands"]
  const all = names.map((name) => `<b style="flex: none; padding: 0 14px">${name}</b>`)
  return `<div ${attributes} style="display: flex; width: 400px; overflow-x: auto; ${style}">${all.join("")}</div>`
}

test.describe("the sweep of text at 200% finds", () => {
  const atItsSide = `the text "${LONG}" is cut at its side`
  const inItsHeight = `the text "${LONG}" is cut above or below`

  test("a text that something cuts at its side", async ({ browser, trial }) => {
    expect(await atTwice(browser, trial({ html: tight(ONE_LINE) }))).toEqual([atItsSide])
  })

  test("a text that something cuts below", async ({ browser, trial }) => {
    const html = tight("overflow: hidden; height: 24px; width: 600px")
    expect(await atTwice(browser, trial({ html }))).toEqual([inItsHeight])
  })

  test("a text that something further out cuts", async ({ browser, trial }) => {
    const html = `<div style="overflow: clip; height: 24px"><p style="margin: 0"><b>${LONG}</b></p></div>`
    expect(await atTwice(browser, trial({ html }))).toEqual([inItsHeight])
  })

  test("a text that a clip-path cuts", async ({ browser, trial }) => {
    const clipped = (sides: string) =>
      trial({ html: tight(`white-space: nowrap; clip-path: inset(${sides})`) })
    for (const sides of ["0", "-4px calc(100% - 200px) -4px 0 round 9px"])
      expect(await atTwice(browser, clipped(sides)), sides).toEqual([
        `the text "${LONG}" is cut by a clip-path`,
      ])
    const wide = tight("width: 600px; clip-path: inset(0 100px 0 -1px)")
    expect(await atTwice(browser, trial({ html: wide }))).toEqual([])
  })

  // The rows of an open list wrap, and so does what stands in a panel.
  for (const part of ["field-description", "dialog-title", "select-row", "tabs-panel", "no-component"])
    test(`an ellipsis where a text has to wrap: ${part}`, async ({ browser, trial }) => {
      const html = tight(ELLIPSIS, `class="pm-${part.split("-")[0]} pm-${part}"`)
      expect(await atTwice(browser, trial({ html }))).toEqual([atItsSide])
    })

  test("an ellipsis in an Input Group that is in none of its two texts", async ({ browser, trial }) => {
    const html = tight(ELLIPSIS, 'class="pm-input-group pm-input-group-frame"')
    expect(await atTwice(browser, trial({ html }))).toEqual([atItsSide])
  })

  test("a one-line text that is cut without an ellipsis, or in its height", async ({ browser, trial }) => {
    const button = 'class="pm-button pm-button-control"'
    expect(await atTwice(browser, trial({ html: tight(ONE_LINE, button) }))).toEqual([atItsSide])
    const low = tight(`${ELLIPSIS}; height: 24px`, button)
    expect(await atTwice(browser, trial({ html: low }))).toEqual([inItsHeight])
  })

  /** A panel that scrolls, with more than one line in it. */
  const panel = (style: string) =>
    `<div style="display: flex; flex-direction: column; width: 600px; height: 56px; overflow-y: auto; ${style}"><b style="flex: none">${LONG}</b><b style="flex: none">Follow the system</b></div>`

  test("a text that begins where nobody can scroll to", async ({ browser, trial }) => {
    const outOfReach = (name: string) => [`the text "${name}" begins where nobody can scroll to`]
    const centred = "justify-content: center"
    expect(await atTwice(browser, trial({ html: tabs(centred) }))).toEqual(outOfReach("General"))
    expect(await atTwice(browser, trial({ html: tabs(centred, 'dir="rtl"') }))).toEqual(outOfReach("General"))
    expect(await atTwice(browser, trial({ html: panel(centred) }))).toEqual(outOfReach(LONG))
    // It stands in the window at first.
    const start = (root: HTMLElement) => void (root.firstElementChild!.scrollLeft = 999)
    expect(await atTwice(browser, trial({ html: tabs(centred), start }))).toEqual(outOfReach("General"))
  })

  test("nothing in the same rows when the user reaches all of them", async ({ browser, trial }) => {
    test.slow()
    for (const html of [
      tabs(""),
      tabs("", 'dir="rtl"'),
      tabs("justify-content: safe center"),
      tabs("flex-direction: row-reverse"),
      tabs("flex-direction: row-reverse", 'dir="rtl"'),
      panel(""),
      panel("flex-direction: column-reverse"),
    ]) {
      expect(await atTwice(browser, trial({ html })), html).toEqual([])
      const start = (root: HTMLElement) => {
        for (const way of [-999, 999]) root.firstElementChild!.scrollBy(way, way)
      }
      expect(await atTwice(browser, trial({ html, start })), `${html}, scrolled`).toEqual([])
    }
  })

  test("a text of which nothing is left", async ({ browser, trial }) => {
    const gone = [`the text "${LONG}" is gone`]
    const title = (style: string) => `<b style="overflow: hidden; ${style}">${LONG}</b>`
    const beside = `<div style="display: flex; width: 320px">${title("flex: 1 1 0; min-width: 0")}<i style="flex: none; width: 10rem">Always</i></div>`
    // Its width would only move back to the usual one, and take its time.
    const slow = `<div>${title("display: block; width: calc(420px - 14rem); transition: width 1s")}</div>`
    const inNarrow = `<style>@container (width < 20rem) { b { display: none } }</style><div style="container-type: inline-size; width: 420px">${title("")}</div>`
    // Nobody can scroll in an area without any height.
    const squeezed = `<div style="display: flex; flex-direction: column; height: 6rem"><p style="flex: none; margin: 0; height: calc(12rem - 120px)"></p><div style="flex: 1 1 0; min-height: 0; overflow-y: auto">${LONG}</div></div>`
    for (const html of [beside, slow, inNarrow, squeezed])
      expect(await cutsOf(browser, trial({ html })), html).toEqual(gone)
    // At the usual size it is there, and has room.
    expect(await atTwice(browser, trial({ html: inNarrow }))).toEqual(gone)
  })

  const reachesOut = [`the text "${LONG}" reaches out of its place`]

  /** The rows of an open list, as high as one line of them, or as the longest one needs. */
  const rows = (height: string, list = "") => {
    const all = ["Light", LONG, "Dark"].map(
      (name) => `<div style="${height}: 2rem; display: flex; align-items: center"><b>${name}</b></div>`,
    )
    return `<div style="width: 200px; background: silver; ${list}">${all.join("")}</div>`
  }

  test("a text that wraps over what stands above or below it", async ({ browser, trial }) => {
    const label = tight("height: 24px; line-height: 1.5rem")
    for (const html of [
      rows("height"),
      rows("height", "max-height: 180px; overflow-y: auto"),
      `${label}<p>Shown to the agent</p>`,
      // Whoever puts such a label on a page has something below it.
      label,
    ])
      expect(await atTwice(browser, trial({ html })), html).toEqual(reachesOut)
    for (const list of ["", "max-height: 180px; overflow-y: auto"])
      expect(await atTwice(browser, trial({ html: rows("min-height", list) })), list).toEqual([])
  })

  test("a text that runs over what stands beside it", async ({ browser, trial }) => {
    const title = (style: string) => `<b style="flex: 1 1 0; min-width: 0; ${style}">${LONG}</b>`
    const item = (style: string, around = "") =>
      `<div style="${around}"><div style="display: flex; gap: 16px; width: 360px">${title(style)}<i style="flex: none">Always</i></div></div>`
    for (const around of ["", "overflow-x: auto", "direction: rtl"])
      expect(await atTwice(browser, trial({ html: item("white-space: nowrap", around) })), around).toEqual(
        expect.arrayContaining(reachesOut),
      )
    // Nothing stands beside it here, but something will on another page.
    expect(await atTwice(browser, trial({ html: tight("white-space: nowrap") }))).toEqual(reachesOut)
    expect(await atTwice(browser, trial({ html: item("") }))).toEqual([])
  })

  /** A row of a menu with its shortcut at the end. */
  const command = (shortcut: string, row = "") =>
    `<div style="position: relative; width: 340px; ${row}">${LONG}<i style="${shortcut}">Ctrl+R</i></div>`

  test("a text that lies on another one", async ({ browser, trial }) => {
    const placed = "position: absolute; right: 0; top: 0"
    const over = [`the texts "${LONG}" and "Ctrl+R" lie over each other`]
    expect(await atTwice(browser, trial({ html: command(placed) }))).toEqual(over)
    // Out of sight, until the user scrolls to it.
    const below = `<div style="height: 80px; overflow-y: auto"><p style="height: 5rem"></p>${command(placed)}</div>`
    expect(await atTwice(browser, trial({ html: below }))).toEqual(over)
    expect(await atTwice(browser, trial({ html: command("flex: none", "display: flex") }))).toEqual([])
    // Hidden from screen readers it is no copy of anything.
    const hidden = command(placed).replace("<i", '<i aria-hidden="true"')
    expect(await atTwice(browser, trial({ html: hidden }))).toEqual(over)
  })

  const CLAMP =
    "width: 260px; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1; overflow: hidden"

  test("a text of several lines that ends early", async ({ browser, trial }) => {
    expect(await atTwice(browser, trial({ html: tight(CLAMP) }))).toEqual([inItsHeight])
  })

  // Its option is an attribute of the outermost element, as every one of a component in Svelte.
  test("a Typography that ends early and has no `maxLines`", async ({ browser, trial }) => {
    const text = (style: string, option = "") =>
      `<div class="pm-typography" ${option}>${tight(style, 'class="pm-typography-text"')}</div>`
    for (const [style, fault] of [
      [CLAMP, inItsHeight],
      [ELLIPSIS, atItsSide],
    ] as const) {
      expect(await atTwice(browser, trial({ html: text(style) })), style).toEqual([fault])
      expect(await atTwice(browser, trial({ html: text(style, 'data-max-lines="set"') })), style).toEqual([])
    }
  })

  test("a text that does not grow, nor its lines", async ({ browser, trial }) => {
    expect(await atTwice(browser, trial({ html: tight("font-size: 16px") }))).toEqual([
      `the text "${LONG}" does not grow with the text size`,
    ])
    expect(await atTwice(browser, trial({ html: tight("line-height: 24px") }))).toEqual([
      `the text "${LONG}" has lines that do not grow with the text size`,
    ])
  })

  test("an icon of the kit, or a Spinner, that does not grow", async ({ browser, trial }) => {
    const side = (length: string) => `style="display: block; width: ${length}; height: ${length}"`
    const icon = (length: string) =>
      `<svg ${side(length)} viewBox="0 0 16 16"><path d="M4 6L8 10L12 6" /></svg>`
    const spinner = (length: string) => `<b class="pm-spinner" ${side(length)}><svg></svg></b>`
    expect(await atTwice(browser, trial({ html: icon("16px") + spinner("16px") }))).toEqual([
      "the icon chevron does not grow with the text size",
      "a Spinner does not grow with the text size",
    ])
    expect(await atTwice(browser, trial({ html: icon("1rem") + spinner("1rem") }))).toEqual([])
    // The drawing of an application is its own affair.
    const own = `<svg ${side("16px")} viewBox="0 0 16 16"><path d="M1 1L8 8" /></svg>`
    expect(await atTwice(browser, trial({ html: own }))).toEqual([])
  })

  test("an icon of the kit, or a Spinner, that grows more than the text", async ({ browser, trial }) => {
    // 16 at the usual size and 64 at 200%, as when it grows twice.
    const side = `style="display: block; width: calc(3rem - 32px); height: calc(3rem - 32px)"`
    const icon = `<svg ${side} viewBox="0 0 16 16"><path d="M4 6L8 10L12 6" /></svg>`
    const spinner = `<b class="pm-spinner" ${side}><svg></svg></b>`
    expect(await atTwice(browser, trial({ html: icon + spinner }))).toEqual([
      "the icon chevron grows more than the text",
      "a Spinner grows more than the text",
    ])
  })

  test("an icon that is larger than its part and lies over what stands beside it", async ({
    browser,
    trial,
  }) => {
    const beside = (part: string, icon: string, gap = 8) =>
      `<div style="display: flex; gap: ${gap}px"><span data-part="icon" style="flex: none; width: 16px; height: 16px; ${part}">` +
      `<svg style="display: block" width="${icon}" height="${icon}" viewBox="0 0 16 16"><path d="M4 6L8 10L12 6" /></svg></span><span>Words</span></div>`
    const chevron = `<svg style="display: block; flex: none" width="1rem" height="1rem" viewBox="0 0 16 16"><path d="M4 6L8 10L12 6" /></svg>`
    const wrong = beside("", "1rem")
    // The words beside it may stand in an element of their own or not.
    const inArea = `<div style="height: 200px; overflow: auto">${wrong}</div>`
    for (const html of [wrong, wrong.replace("<span>Words</span>", "Words"), inArea])
      expect(await atTwice(browser, trial({ html })), html).toEqual([
        "the icon chevron is larger than its part and lies over what stands beside it",
      ])
    const right = [
      // As large as its part, which grows.
      beside("width: 1rem; height: 1rem", "100%"),
      // It reaches out, and only into the gap.
      beside("", "1rem", 24),
      // On the corner of something, where it is placed to lie over what is there.
      `<div style="display: flex; position: relative">${beside("position: absolute", "1rem")}<span>Words</span></div>`,
      // What reaches out is cut off.
      beside("overflow: clip", "1rem"),
      // Out of sight in an area that scrolls, and so not over what stands below it or behind it.
      `<div style="height: 80px; overflow-y: auto">${`<p>${chevron}</p>`.repeat(9)}</div><p style="height: 900px; background: silver">Below</p>`,
      `<div style="display: flex"><div style="display: flex; flex: none; width: 80px; overflow-x: auto">${chevron.repeat(9)}</div><p>Behind it stand more words than one</p></div>`,
    ]
    for (const html of right) expect(await atTwice(browser, trial({ html })), html).toEqual([])
  })

  test("a box that does not grow with the text on it", async ({ browser, trial }) => {
    const html = tight("height: 40px; line-height: 2.5rem; width: 600px; background: silver")
    const sticksOut = [`the text "${LONG}" sticks out of what it is drawn on`]
    expect(await atTwice(browser, trial({ html }))).toEqual(sticksOut)
    // What cuts it at its sides alone lets it stick out below.
    const inside = `<div style="overflow-x: clip">${html}</div>`
    const outside = html.replace("height: 40px", "overflow-x: clip; height: 40px")
    for (const html of [inside, outside]) expect(await atTwice(browser, trial({ html }))).toEqual(sticksOut)
  })

  test("what is wider than the window", async ({ browser, trial }) => {
    const window = { width: 400, height: 300 }
    const wide = ["panel reaches out of the window: it is 480 wide in 400"]
    const box = (style: string) =>
      `<div data-part="panel" style="width: 15rem; height: 10px; background: silver; ${style}"></div>`
    expect(await atTwice(browser, trial({ html: box(""), window }))).toEqual(wide)
    // To the left of the window nobody can scroll, so the page itself does not get wider.
    expect(await atTwice(browser, trial({ html: box("position: fixed; right: 0"), window }))).toEqual(wide)
  })

  test("a text that leaves the window", async ({ browser, trial }) => {
    const window = { width: 300, height: 100 }
    const leaves = `the text "${LONG}" leaves the window`
    const html = tight("width: max-content")
    expect(await atTwice(browser, trial({ html, window }))).toContain(leaves)
    // Nobody can scroll to the lower end of what is fixed to the window.
    const panel = tight("position: fixed; left: 0; top: 60px; line-height: 2rem; width: 290px")
    expect(await atTwice(browser, trial({ html: panel, window }))).toContain(leaves)
  })

  test("an open panel that leaves the window, although the page scrolls there", async ({
    browser,
    trial,
  }) => {
    const open = (root: HTMLElement) => root.querySelector<HTMLElement>("[popover]")!.showPopover()
    const panel = (style: string, above = "0") =>
      `<div style="height: 60rem"></div><div data-part="panel" popover="manual" style="margin: 0; border: 0; inset: 700px auto auto 0; ${style}"><p style="margin: 0; padding-top: ${above}">${LONG}</p></div>`
    for (const place of ["position: absolute", "position: fixed"]) {
      const found = (html: string) => atTwice(browser, trial({ html, start: open }))
      expect(await found(panel(place)), place).toEqual([])
      expect(await found(panel(place, "3rem")), place).toEqual([
        `the text "${LONG}" leaves the window`,
        "panel reaches out of the window above or below",
      ])
      // Its texts are still in the window, and its edge is not.
      const edge = `${place}; padding-bottom: 3rem`
      expect(await found(panel(edge)), place).toEqual(["panel reaches out of the window above or below"])
      const scrolls = `${place}; max-height: 80px; overflow-y: auto`
      expect(await found(panel(scrolls, "3rem")), place).toEqual([])
    }
  })

  /** A field without anything around its line. */
  const field = (style: string, attributes: string) =>
    `<input ${attributes} style="font: 1rem / 1.5rem Inter; padding: 0; border: 0; ${style}" />`

  test("a field that is lower than its line, or too narrow for its placeholder", async ({
    browser,
    trial,
  }) => {
    const low = field("height: 24px; width: 600px", `value="${LONG}"`)
    expect(await atTwice(browser, trial({ html: low }))).toEqual([inItsHeight])
    const narrow = field("height: 1.5rem; width: 200px", `placeholder="${LONG}"`)
    expect(await atTwice(browser, trial({ html: narrow }))).toEqual([atItsSide])
  })

  /** A text area of two lines, in which the text takes one. */
  const area = (style: string) =>
    field(`width: 200px; height: 48px; ${style}`, "").replace("<input", "<textarea").replace("/>", ">") +
    `${LONG}</textarea>`

  test("a text area that neither grows nor scrolls", async ({ browser, trial }) => {
    expect(await atTwice(browser, trial({ html: area("overflow: hidden") }))).toEqual([inItsHeight])
  })

  test("a text that is only cut after the steps", async ({ browser, trial }) => {
    const start = (root: HTMLElement) => {
      const [button, panel] = root.children as unknown as HTMLElement[]
      button!.onclick = () => (panel!.hidden = false)
    }
    const button = '<button data-part="control" style="font-size: 1rem">Open</button>'
    const exhibit = trial({ html: button + tight(ONE_LINE, "hidden"), start, do: [{ press: "control" }] })
    expect(await atTwice(browser, exhibit)).toEqual([`${atItsSide}, after its steps`])
  })

  test("a second copy of a text that a screen reader hears, or that is nowhere whole", async ({
    browser,
    trial,
  }) => {
    const whole = `<p>${LONG}</p>`
    expect(await atTwice(browser, trial({ html: whole + tight(ONE_LINE) }))).toEqual([atItsSide])
    const alone = tight(ONE_LINE, 'aria-hidden="true"')
    expect(await atTwice(browser, trial({ html: alone }))).toEqual([atItsSide])
    // As in the pill of Tabs, whose labels stand below it.
    expect(await atTwice(browser, trial({ html: whole + alone }))).toEqual([])
  })

  test("an ellipsis that never shows, because it stands on a row of boxes", async ({ browser, trial }) => {
    const html = tight(`${ELLIPSIS}; display: flex`, 'class="pm-button pm-button-control"')
    expect(await atTwice(browser, trial({ html }))).toEqual([atItsSide])
    const inside = `<span style="${ELLIPSIS}">${LONG}</span>`
    expect(await atTwice(browser, trial({ html: html.replace(LONG, inside) }))).toEqual([])
  })

  test("nothing in a field that has room and a line around it", async ({ browser, trial }) => {
    const line = "border: 2px solid silver"
    const html = [
      field(`width: 600px; height: 3rem; ${line}`, `value="${LONG}"`),
      field(`width: 600px; height: 3rem; ${line}`, `placeholder="${LONG}"`),
      area(`overflow: auto; ${line}`),
      area(`overflow: hidden; height: 9rem; ${line}`),
    ].join("")
    expect(await atTwice(browser, trial({ html }))).toEqual([])
  })

  test("nothing in the same places when they have room", async ({ browser, trial }) => {
    const html = [
      // To what scrolls, the user reaches.
      tight("overflow-x: auto; white-space: nowrap"),
      tight("overflow-y: scroll; height: 30px"),
      area("overflow: auto"),
      field("width: 100px; height: 1.5rem", `value="${LONG}"`),
      tight("height: 2.5rem; line-height: 2.5rem; width: 600px; background: silver"),
      tight("scale: 0.97; width: 600px"),
      `<div style="height: 60rem"></div>${LONG}`,
    ].join("")
    expect(await atTwice(browser, trial({ html }))).toEqual([])
  })
})

test.describe("the sweep of text at 200% leaves alone", () => {
  // As section 1 of components.md names them.
  for (const part of [
    "button-label",
    "toggle-label",
    "toggle-group-item",
    "tabs-tab",
    "badge-label",
    "input-group-start-text",
    "input-group-end-text",
    "dropdown-menu-row",
    "select-trigger",
  ])
    test(`a one-line text that ends with an ellipsis: ${part}`, async ({ browser, trial }) => {
      const html = `<div class="pm-card pm-card-card"><div class="pm-${part}"><b>${tight(ELLIPSIS)}</b></div></div>`
      expect(await atTwice(browser, trial({ html }))).toEqual([])
    })

  test("a text that nobody sees", async ({ browser, trial }) => {
    const html = [
      tight(`${ONE_LINE}; opacity: 0`),
      tight(`${ONE_LINE}; visibility: hidden`),
      tight(`${ONE_LINE}; display: none`),
      // Folded up, as the content of what is closed.
      tight(`${ONE_LINE}; height: 0`),
      // For screen readers alone.
      tight(`${ONE_LINE}; position: absolute; width: 1px; height: 1px; clip-path: inset(50%)`),
    ].join("")
    expect(await atTwice(browser, trial({ html }))).toEqual([])
  })

  test("a text out of sight to which the user scrolls, or in the pill of a row", async ({
    browser,
    trial,
  }) => {
    const list = `<div style="height: 80px; overflow-y: auto">${"<p>Always light</p>".repeat(4)}<p>${LONG}</p></div>`
    // They would lie where the rows go on out of sight.
    const after = "<p>Shown to the agent</p>".repeat(5)
    expect(await atTwice(browser, trial({ html: list + after }))).toEqual([])
    for (const start of [clips, holds, lies])
      expect(await atTwice(browser, trial({ html: row("Light"), start }))).toEqual([])
  })

  test("what stands in a box that is too small for it and is not held by it", async ({ browser, trial }) => {
    const box = (inside: string) => `<div style="overflow: hidden; height: 20px; width: 20px">${inside}</div>`
    const start = (root: HTMLElement) => {
      root.querySelector("dialog")!.showModal()
      root.querySelector<HTMLElement>("[popover]")!.showPopover()
    }
    const html = [
      box(tight("position: absolute; left: 0; top: 0; width: 600px")),
      box(tight("position: fixed; left: 0; top: 99px; width: 600px")),
      box(`<dialog>${tight("width: 600px")}</dialog>`),
      box(tight("position: absolute; width: 600px", "popover")).replace(
        "overflow",
        "position: relative; overflow",
      ),
    ].join("")
    expect(await atTwice(browser, trial({ html, start }))).toEqual([])
    // What is placed has to be held where its place is asked for.
    for (const place of ["position: relative", "scale: 0.97", "transform: none; translate: 1px"]) {
      const held = box(tight("position: absolute")).replace("overflow", `${place}; overflow`)
      expect(await cutsOf(browser, trial({ html: held })), place).toEqual([
        `the text "${LONG}" is cut at its side`,
      ])
    }
  })

  test("a row that is longer than what holds it, in an area that scrolls", async ({ browser, trial }) => {
    // The second one leaves room for the focus lines of its entries, which it would cut off.
    for (const area of ["", "margin: -4px; padding: 4px"]) {
      const row = `<div style="overflow-x: auto; ${area}">${tabs("").replace("overflow-x: auto", "")}</div>`
      const html = `<div style="width: 400px">${row}<p>Theme</p></div>`
      expect(await atTwice(browser, trial({ html })), area).toEqual([])
    }
    const shade = '<i style="position: absolute; inset: 0 0 0 auto; width: 40px"></i>'
    const html = `<div style="position: relative; width: 400px; overflow-x: auto">${tabs("").replace("overflow-x: auto", "")}${shade}</div>`
    expect(await atTwice(browser, trial({ html })), "with a shade at its end").toEqual([])
  })

  test("an open panel over the texts of the page", async ({ browser, trial }) => {
    const panel = (attributes: string, style: string) =>
      `<div ${attributes} style="position: absolute; margin: 0; background: silver; ${style}">${LONG}</div>`
    const html = `<div style="position: relative">${"<p>Always light</p>".repeat(5)}${panel("", "inset: 0 auto auto 0")}${panel("popover", "")}</div>`
    const start = (root: HTMLElement) => root.querySelector<HTMLElement>("[popover]")!.showPopover()
    expect(await atTwice(browser, trial({ html, start }))).toEqual([])
  })

  test("an open panel whose fill is an element of its own", async ({ browser, trial }) => {
    const panel = (fill: string) =>
      `<div style="position: absolute; top: 0; left: 0"><i style="position: absolute; inset: 0; ${fill}; pointer-events: none"></i><b style="position: relative">${LONG}</b></div>`
    const page = (fill: string) =>
      `<div style="position: relative; width: 600px"><p>Always light</p>${panel(fill)}</div>`
    expect(await atTwice(browser, trial({ html: page("background: silver") }))).toEqual([])
    // Without the fill both can be seen.
    expect(await cutsOf(browser, trial({ html: page("") }))).toEqual([
      `the texts "Always light" and "${LONG}" lie over each other`,
    ])
  })

  test("a small label over the corner of what it belongs to", async ({ browser, trial }) => {
    const label = '<b style="position: absolute; top: -8px; right: -8px">3</b>'
    const html = `<div style="position: relative; width: 40px; height: 40px; background: silver">${label}</div>`
    expect(await atTwice(browser, trial({ html }))).toEqual([])
  })
})

test("the lists of the sweep name only components of the kit", () => {
  const files = COMPONENTS.map(({ file }) => file)
  expect(files).toEqual(expect.arrayContaining([...Object.keys(MAY_END_EARLY), SEVERAL_LINES]))
})
