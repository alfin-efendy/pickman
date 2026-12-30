// What a control does with a <fieldset disabled> when the application moves it: the one around it now counts, and
// not the one in which it began.

import type { Page } from "@playwright/test"

import { draw, events, expect, set, settle, test } from "./controls/controls"
import type { Stage } from "./runner/page"

declare const stage: Stage

/** The part of each control that is dimmed. */
const DIMMED = {
  "toggle-group": "list",
  tabs: "tab/two",
  "radio-group": "list",
  checkbox: "row",
  toggle: "control",
  button: "control",
  link: "control",
  switch: "track",
  input: "control",
  textarea: "control",
}
type Kind = keyof typeof DIMMED
const KINDS = Object.keys(DIMMED) as Kind[]

type Moving = {
  /** Holds the control with all that Svelte has put around it. */
  moved: HTMLElement
  /** Stands in a shadow root. */
  inside: HTMLElement
}

/** Puts places beside the fieldset of the composition, to which the control can go. */
const prepare = (page: Page) =>
  page.evaluate(() => {
    const start = document.querySelector("fieldset")!
    const places = document.createElement("section")
    places.innerHTML = `
      <div id="outside"></div>
      <fieldset id="off" disabled></fieldset>
      <fieldset id="on"></fieldset>
      <fieldset disabled><fieldset id="nested"></fieldset></fieldset>
      <fieldset disabled><legend id="legend"></legend><legend id="second"></legend></fieldset>
      <fieldset disabled><legend><fieldset id="off-in-legend" disabled></fieldset></legend></fieldset>
      <fieldset disabled><div id="host"></div></fieldset>`
    start.after(places)
    const root = document.getElementById("host")!.attachShadow({ mode: "open" })
    for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
      root.append(style.cloneNode(true))
    const [moved, inside] = [document.createElement("div"), document.createElement("div")]
    root.append(inside)
    moved.append(...start.childNodes)
    start.append(moved)
    Object.assign(window, { moved, inside } satisfies Moving)
  })

async function moveTo(page: Page, place: string) {
  await page.evaluate((place) => {
    const { moved, inside } = window as never as Moving
    if (place === "nowhere") moved.remove()
    else (place === "shadow" ? inside : document.getElementById(place)!).append(moved)
  }, place)
  await settle(page)
}

const look = (page: Page, kind: Kind) =>
  page.evaluate(
    ([dimmed, isNative]) => {
      const { moved } = window as never as Moving
      const it = [...moved.querySelectorAll("[data-pressable], input, textarea")].at(-1)!
      const part = moved.querySelector(`[data-part="${dimmed}"]`)!
      return {
        isOff: isNative ? it.matches(":disabled") : it.matches("[aria-disabled=true]:not([href])"),
        isDimmed: getComputedStyle(part).opacity === "0.5",
        // This says only what the application does. The browser knows of the fieldset by itself.
        attribute: it.hasAttribute("disabled"),
      }
    },
    [DIMMED[kind], kind !== "link"] as const,
  )

const OFF = { isOff: true, isDimmed: true, attribute: false }
const ON = { isOff: false, isDimmed: false, attribute: false }

/** How much the click of a script tells here. */
async function clicked(page: Page) {
  const before = (await events(page)).length
  await page.evaluate(() => {
    const { moved } = window as never as Moving
    const all = [...moved.querySelectorAll<HTMLElement>("[data-pressable]")]
    all.at(-1)?.click()
  })
  await draw(page)
  return (await events(page)).length - before
}

const WAY = [
  ["outside", ON],
  ["off", OFF],
  ["on", ON],
  ["nested", OFF],
  ["legend", ON],
  ["second", OFF],
  ["off-in-legend", OFF],
  ["shadow", ON],
  ["off", OFF],
  ["nowhere", undefined],
  ["outside", ON],
  ["nowhere", undefined],
  ["nested", OFF],
] as const

for (const kind of KINDS)
  test(`a ${kind} that is moved follows the fieldset that is around it now`, async ({ open }) => {
    const isGroup = ["toggle-group", "tabs", "radio-group"].includes(kind)
    for (const fieldset of [true, false])
      await open("in-a-fieldset", { with: { kind, fieldset } }, async (page) => {
        await prepare(page)
        await settle(page)
        expect(await look(page, kind)).toEqual(fieldset ? OFF : ON)
        for (const [place, wanted] of WAY) {
          await moveTo(page, place)
          if (wanted === undefined) continue
          expect(await look(page, kind), place).toEqual(wanted)
          const told = await clicked(page)
          if (wanted === OFF) expect(told, place).toBe(0)
          // A second press finds the entry of a group chosen, and a field tells nothing of one.
          else if (!isGroup && kind !== "input" && kind !== "textarea") expect(told, place).toBe(1)
        }
      })
  })

test("a control that was moved hears of its new fieldset, and of the old one no more", async ({ open }) => {
  for (const kind of KINDS)
    await open("in-a-fieldset", { with: { kind } }, async (page) => {
      await prepare(page)
      await moveTo(page, "on")
      await set(page, { fieldset: true })
      await settle(page)
      expect(await look(page, kind), kind).toEqual(ON)
      for (const isOff of [true, false]) {
        await page.evaluate((isOff) => {
          document.querySelector<HTMLFieldSetElement>("#on")!.disabled = isOff
        }, isOff)
        await settle(page)
        expect(await look(page, kind), kind).toEqual(isOff ? OFF : ON)
      }
      // What holds it goes into another one, and the control stays where it is in there.
      await page.evaluate(() => document.getElementById("off")!.append(document.getElementById("on")!))
      await settle(page)
      expect(await look(page, kind), kind).toEqual(OFF)
    })
})

test("a control that gets a fieldset while it is off the page follows it when it is back", async ({
  open,
}) => {
  await open("in-a-fieldset", { with: { kind: "link" } }, async (page) => {
    await prepare(page)
    await moveTo(page, "nowhere")
    await page.evaluate(() => {
      const { moved } = window as never as Moving
      const around = document.createElement("fieldset")
      around.disabled = true
      around.append(moved)
      document.getElementById("outside")!.append(around)
    })
    await settle(page)
    expect(await look(page, "link")).toEqual(OFF)
  })
})

test("a control that comes back in another shadow root follows its fieldset before the first press", async ({
  open,
}) => {
  for (const kind of ["link", "button", "switch"] as const)
    await open("in-a-fieldset", { with: { kind } }, async (page) => {
      await prepare(page)
      await moveTo(page, "nowhere")
      // Only the new shadow root changes. Nobody adds anything to the document to wake up an old observer.
      await page.evaluate(() => {
        const { moved, inside } = window as never as Moving
        const fieldset = document.createElement("fieldset")
        fieldset.disabled = true
        inside.append(fieldset)
        fieldset.append(moved)
      })
      await draw(page)
      await draw(page)
      expect(await look(page, kind), kind).toEqual(OFF)
      expect(await clicked(page), kind).toBe(0)
      await page.evaluate(() => {
        const { inside } = window as never as Moving
        inside.querySelector("fieldset")!.disabled = false
      })
      await settle(page)
      expect(await look(page, kind), kind).toEqual(ON)
      expect(await clicked(page), kind).toBe(1)
    })
})

for (const clickedAtOnce of [false, true])
  test(`a link that comes back before the styles is disabled${clickedAtOnce ? " even for an immediate click" : ""}`, async ({
    open,
  }) => {
    await open("in-a-fieldset", { with: { kind: "link" } }, async (page) => {
      await prepare(page)
      await moveTo(page, "nowhere")
      await page.evaluate((clickedAtOnce) => {
        const { moved, inside } = window as never as Moving
        const root = inside.getRootNode() as ShadowRoot
        root.querySelectorAll("style, link").forEach((it) => it.remove())
        const fieldset = document.createElement("fieldset")
        fieldset.disabled = true
        inside.append(fieldset)
        fieldset.append(moved)
        if (clickedAtOnce) moved.querySelector("a")!.click()
      }, clickedAtOnce)
      await draw(page)
      await draw(page)
      expect.soft(await events(page)).toEqual([])
      expect((await look(page, "link")).isOff).toBe(true)
    })
  })

test("a control enabled again before its move takes the first press in its new window", async ({ open }) => {
  for (const kind of ["button", "switch"] as const)
    await open("in-a-fieldset", { with: { kind, fieldset: true } }, async (page) => {
      await set(page, { fieldset: false })
      await page.evaluate(() => {
        const frame = document.body.appendChild(document.createElement("iframe"))
        const inside = frame.contentDocument!
        for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
          inside.head.append(style.cloneNode(true))
        inside.body.append(document.querySelector("fieldset")!)
      })
      await settle(page)
      await page.frameLocator("iframe").locator("[data-pressable]").click()
      await draw(page)
      expect(await events(page), kind).toEqual([["onPress", kind === "button" ? "pressed" : true]])
    })
})

test("nothing listens any more when the last control has gone", async ({ open }) => {
  await open("in-a-fieldset", { with: { kind: "button" } }, async (page) => {
    await prepare(page)
    const listening = await page.evaluateHandle(() => {
      const all = new Set<MutationObserver>()
      const { observe, disconnect } = MutationObserver.prototype
      MutationObserver.prototype.observe = function (node, options) {
        if (options?.attributeFilter?.includes("disabled")) all.add(this)
        observe.call(this, node, options)
      }
      MutationObserver.prototype.disconnect = function () {
        all.delete(this)
        disconnect.call(this)
      }
      return all
    })
    const count = () => listening.evaluate((all) => all.size)
    await moveTo(page, "shadow")
    expect(await count()).toBe(1)
    await page.evaluate(() => stage.close())
    expect(await count()).toBe(0)
  })
})
