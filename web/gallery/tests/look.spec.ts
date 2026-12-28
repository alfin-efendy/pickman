// What the generated stylesheets of the components do in a browser. They are made here from the
// contract with every form, and from each contract of design/components/, so that a later contract
// is covered without a change to this file. What look.ts holds is tested beside the writer.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { expect, test } from "@playwright/test"
import type { Browser, Page } from "@playwright/test"

import type { Contract, Part } from "../../../tools/contracts/types"
import { AXES, branches, type Branch } from "../../../tools/contracts/value"
import {
  contractOf,
  everyForm,
  kit,
  lookOf,
  ROOT,
  small,
} from "../../../tools/generate/look/svelte/test/trial"

const BROWSERS = ["chromium", "firefox", "webkit"] as const
const tokens = readFileSync(join(ROOT, "web", "svelte", "src", "tokens", "tokens.css"), "utf8")

/** A page with the tokens, the stylesheets of these contracts and this body. */
async function open(browser: Browser, contracts: Contract[], body: string, before = ""): Promise<Page> {
  const page = await browser.newPage()
  await fill(page, contracts, body, before)
  return page
}
const fill = (page: Page, contracts: Contract[], body: string, before = "") =>
  page.setContent(
    `<!doctype html><style>${before}</style><style>${tokens}</style>${contracts
      .map((contract) => `<style>${lookOf(contract, "look.css")}</style>`)
      .join("")}<body style="margin: 0">${body}</body>`,
  )

/** Another width of the window. WebKit gives its media queries the new one only with the next frame. */
async function widen(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 800 })
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(undefined)))),
  )
}

/** One property of the elements with these ids. */
const styles = (page: Page, property: string, ...ids: string[]) =>
  page.evaluate(
    ([property, ids]) =>
      ids.map((id) => getComputedStyle(document.getElementById(id)!).getPropertyValue(property).trim()),
    [property, ids] as const,
  )
const colorOf = async (page: Page, token: string) => {
  const [color] = await page.evaluate((token) => {
    const element = document.body.appendChild(document.createElement("i"))
    element.style.color = `var(${token})`
    const { color } = getComputedStyle(element)
    element.remove()
    return [color]
  }, token)
  return color!
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
const variable = (token: string) => `var(--pm-${kebab(token.slice(1, -1)).replaceAll(".", "-")})`

/** The declarations that a person would write for one value of a part. */
function byHand(property: string, end: Branch["end"], part: Part): string {
  const none = end === "none"
  const value = typeof end === "number" ? `${end}px` : none ? "initial" : variable(String(end))
  const plain = typeof end === "number" ? `${end}` : value
  const shadow = typeof part.shadow === "string" ? `, ${variable(part.shadow)}` : ""
  const lineWidth = typeof part.lineWidth === "number" ? part.lineWidth : 1
  const text = (step: string) => `var(--pm-${kebab(String(end).slice(1, -1)).replace(".", "-")}-${step})`
  const forms: Record<string, string> = {
    width: `width: ${value}`,
    height: `min-height: ${value}`,
    minWidth: `min-width: ${value}`,
    maxWidth: `max-width: ${value}`,
    maxHeight: `max-height: ${value}`,
    size: `width: ${value}; height: ${value}`,
    paddingX: `padding-left: ${value}; padding-right: ${value}`,
    paddingY: `padding-top: ${value}; padding-bottom: ${value}`,
    paddingStart: `padding-left: ${value}`,
    paddingEnd: `padding-right: ${value}`,
    gap: `column-gap: ${value}; row-gap: ${value}`,
    offset: `margin-left: ${value}`,
    radius: `border-top-left-radius: ${value}`,
    fill: `background-color: ${none ? "transparent" : value}`,
    line: `box-shadow: inset 0 0 0 ${lineWidth}px ${none ? "transparent" : value}${shadow}`,
    lineWidth: `stroke-width: ${value}`,
    ring: none ? "outline-style: none" : `outline-style: solid; outline-color: ${value}`,
    ringWidth: `outline-width: ${value}`,
    ringGap: `outline-offset: ${value}`,
    color: `color: ${none ? "inherit" : value}`,
    shadow: `box-shadow: ${none ? "none" : value}`,
    opacity: `opacity: ${none ? 1 : plain}`,
    scale: `scale: ${none ? 1 : plain}`,
    underline: `text-decoration-line: ${end === true ? "underline" : "none"}`,
    text: none
      ? "font-size: inherit"
      : `font-family: ${text("family")}; font-size: ${text("size")}; line-height: ${text("line")}; ` +
        `font-weight: ${text("weight")}; letter-spacing: calc(${text("tracking")} * 1em)`,
  }
  if (!(property in forms)) throw new Error(`no form for ${property}`)
  return forms[property]!
}

type Tried = { what: string; root: string; own: string; kind: string; expected: string; variable: string }

/** Every branch of every value of a contract, as attributes and what then has to hold. */
function branchesOf(contract: Contract, wide: boolean): Tried[] {
  const prefix = `pm-${kebab(contract.name.replace(/^./, (letter) => letter.toLowerCase()))}`
  return Object.entries(contract.parts).flatMap(([part, look]) => {
    const { about: _about, on: _on, ...values } = look
    return Object.entries(values).flatMap(([property, value]) =>
      branches<Branch["end"]>(value).flatMap(({ axes, end }): Tried[] => {
        const root: string[] = []
        const own: string[] = []
        for (const { axis, entry } of axes) {
          if (axis === "device") {
            if (entry === "touch") return []
          } else if (axis === "window") {
            if ((entry === "wide") !== wide) return []
          } else if (axis === "state" || axis === "choice") {
            if (entry !== "rest") root.push(`data-${axis}-${entry}`)
          } else if (axis === "entry") own.push(`data-entry="${entry}"`)
          else {
            const option = contract.options[axis]
            // An option that the web does not have is never set here.
            if (option?.only && !option.only.includes("web")) return []
            if (entry !== "unset") (option ? root : own).push(`data-${kebab(axis)}="${entry}"`)
          }
        }
        // In a row, the states are those of the row.
        if (own.some((one) => one.startsWith("data-entry"))) own.push(...root.splice(0))
        // A line of its own is drawn with `line`, and the width stands in the same shadow.
        if ((property === "lineWidth" || property === "shadow") && look.line !== undefined) return []
        return [
          {
            what: `${contract.name} ${part}.${property} ${axes.map((one) => `${one.axis}=${one.entry}`).join(" ")}`,
            root: root.join(" "),
            own: own.join(" "),
            kind: `${prefix}-${part.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
            expected: byHand(property, end, look),
            variable: property === "offset" ? `--${prefix}-${kebab(part)}-offset` : "",
          },
        ]
      }),
    )
  })
}

/** What differs from the value by hand, for each branch. */
const differences = (page: Page, tried: Tried[], prefix: string) =>
  page.evaluate(
    ([tried, prefix]) =>
      tried.flatMap(({ what, root, own, kind, expected, variable }) => {
        const around = document.createElement("div")
        around.innerHTML = `<div class="${prefix}" ${root}><p class="${kind}" ${own}></p></div><p></p>`
        document.body.append(around)
        const [part, model] = around.querySelectorAll("p")
        // Both start from the same element, without what a browser gives a paragraph.
        for (const one of [part!, model!]) one.style.margin = "0"
        if (variable !== "") part!.style.marginLeft = `var(${variable})`
        model!.style.boxSizing = "border-box"
        model!.style.cssText += `;${expected}`
        const names = expected.split(";").map((one) => one.split(":")[0]!.trim())
        const [is, should] = [getComputedStyle(part!), getComputedStyle(model!)]
        const wrong = names
          .filter((name) => is.getPropertyValue(name) !== should.getPropertyValue(name))
          .map(
            (name) =>
              `${what}: ${name} is ${is.getPropertyValue(name)}, not ${should.getPropertyValue(name)}`,
          )
        around.remove()
        return wrong
      }),
    [tried, prefix] as const,
  )

for (const name of BROWSERS)
  test.describe(name, () => {
    let browser: Browser
    test.beforeAll(async ({ playwright }) => {
      browser = await playwright[name].launch()
    })
    test.afterAll(() => browser.close())

    test("every branch of every value of the contract with every form counts", async () => {
      const contract = everyForm()
      const page = await open(browser, [contract], "")
      for (const wide of [true, false]) {
        await widen(page, wide ? 1000 : 500)
        const tried = branchesOf(contract, wide)
        expect(tried.length).toBeGreaterThan(50)
        expect(await differences(page, tried, "pm-toggle-group")).toEqual([])
      }
    })

    test("of several states the last one that the value names counts, in the order of the states", async () => {
      const states = AXES.state.filter((state) => state !== "rest")
      const pairs = states.flatMap((first, index) =>
        states.slice(index + 1).map((last) => [first, last] as const),
      )
      const ids = pairs.map((pair) => pair.join("-"))
      // The attributes stand in the order that would mislead a stylesheet that went by it.
      const body = [...pairs, states, []].map(
        (held) =>
          `<div id="${held.length === 2 ? held.join("-") : held.length === 0 ? "none" : "all"}" ` +
          `class="pm-toggle-group-control" ${held
            .toReversed()
            .map((state) => `data-state-${state}`)
            .join(" ")}></div>`,
      )
      // Nor does the order count in which the contract writes them.
      const contract = everyForm()
      for (const property of ["fill", "ring"] as const) {
        const { state } = contract.parts["control"]![property] as { state: Record<string, string> }
        contract.parts["control"]![property] = {
          state: Object.fromEntries(Object.entries(state).reverse()) as Record<string, "none">,
        }
      }
      const page = await open(browser, [contract], body.join(""))

      const fills: Record<string, string> = {
        rest: await colorOf(page, "--pm-color-card"),
        hover: await colorOf(page, "--pm-color-hover"),
        pressed: await colorOf(page, "--pm-color-pressed"),
        disabled: await colorOf(page, "--pm-color-background"),
      }
      const named = ({ held }: { held: readonly string[] }) =>
        held.findLast((state) => state in fills) ?? "rest"
      const found = await styles(page, "background-color", ...ids, "all", "none")
      expect(Object.fromEntries([...ids, "all", "none"].map((id, index) => [id, found[index]]))).toEqual({
        ...Object.fromEntries(pairs.map((held, index) => [ids[index], fills[named({ held })]])),
        all: fills["disabled"],
        none: fills["rest"],
      })
      expect(new Set(Object.values(fills)).size).toBe(4)

      // The ring names every state, and is none at rest and while it is disabled.
      const rings: Record<string, string> = {
        hover: "--pm-color-border",
        active: "--pm-color-border-strong",
        pressed: "--pm-color-outline",
        focus: "--pm-color-ring",
        error: "--pm-color-destructive-tint-hover",
        loading: "--pm-color-primary-tint",
      }
      for (const [index, [, last]] of pairs.entries()) {
        const [style] = await styles(page, "outline-style", ids[index]!)
        expect({ pair: ids[index], style }).toEqual({
          pair: ids[index],
          style: last === "disabled" ? "none" : "solid",
        })
        if (last === "disabled") continue
        const [color] = await styles(page, "outline-color", ids[index]!)
        expect({ pair: ids[index], color }).toEqual({
          pair: ids[index],
          color: await colorOf(page, rings[last]!),
        })
      }
    })

    test("the option pressed and the state pressed give four different fills", async () => {
      const face = (id: string, attributes: string) =>
        `<button id="${id}" class="pm-toggle-group-face" ${attributes}></button>`
      const page = await open(
        browser,
        [everyForm()],
        [
          face("on", 'data-pressed="true"'),
          face("on-held", 'data-pressed="true" data-state-pressed'),
          face("off", 'data-pressed="false"'),
          face("off-held", 'data-pressed="false" data-state-pressed'),
          face("missing", ""),
        ].join(""),
      )
      const expected = ["primary-fill", "primary-pressed", "background", "card", "background"]
      const found = await styles(page, "background-color", "on", "on-held", "off", "off-held", "missing")
      expect(found).toEqual(await Promise.all(expected.map((one) => colorOf(page, `--pm-color-${one}`))))
      expect(new Set(found).size).toBe(4)
    })

    test("a rule of the application without a layer wins, wherever it stands", async () => {
      const page = await open(
        browser,
        [everyForm()],
        '<div id="one" class="pm-toggle-group-control" data-variant="primary" data-state-hover></div>',
        ".pm-toggle-group-control { background-color: rgb(1, 2, 3); padding-inline: 5px }",
      )
      expect(await styles(page, "background-color", "one")).toEqual(["rgb(1, 2, 3)"])
      expect(await styles(page, "padding-left", "one")).toEqual(["5px"])
      expect(await styles(page, "border-top-left-radius", "one")).toEqual(["999px"])
    })

    test("text sizes, lines and the heights of controls follow the text of the user, and nothing else", async () => {
      const page = await open(
        browser,
        [everyForm(), contractOf("Switch")],
        `<style>html { font-size: 32px }</style>
         <div id="control" class="pm-toggle-group" data-variant="primary">
           <div id="part" class="pm-toggle-group-control"></div><p id="label" class="pm-toggle-group-label"></p>
         </div><div id="track" class="pm-switch-track"></div>`,
      )
      expect(await styles(page, "min-height", "part", "track")).toEqual(["80px", "28px"])
      expect(await styles(page, "font-size", "label")).toEqual(["28px"])
      expect(await styles(page, "line-height", "label")).toEqual(["40px"])
      expect(await styles(page, "padding-left", "part")).toEqual(["16px"])
      expect(await styles(page, "max-width", "part")).toEqual(["320px"])
      expect(await styles(page, "--pm-toggle-group-press-area", "control")).toEqual(["24px"])
    })

    test("639 is compact and 640 is wide", async () => {
      const page = await open(browser, [everyForm()], '<div id="one" class="pm-toggle-group-control"></div>')
      for (const [width, expected] of [
        [639, "160px"],
        [640, "200px"],
      ] as const) {
        await widen(page, width)
        expect(await styles(page, "min-width", "one")).toEqual([expected])
      }
    })

    test("the ring has the radius of its part plus gap and width", async () => {
      const radii = { mark: 6, row: 8, panel: 16, container: 24, full: 999 }
      const contract = small("Card", {
        parts: Object.fromEntries(
          Object.keys(radii).map((radius) => [
            radius,
            {
              size: 60,
              radius: `{radius.${radius}}`,
              ring: { state: { focus: "{color.foreground}" } },
              ringWidth: 2,
              ringGap: 2,
            },
          ]),
        ),
      })
      // Beside each ring stands a box of its size whose border is drawn with the radius by hand.
      const place = (left: number, top: number) => `position: absolute; left: ${left}px; top: ${top}px`
      const body = Object.entries(radii).map(
        ([name, radius], index) =>
          `<div class="pm-card-${name}" data-state-focus style="${place(20 + index * 100, 20)}"></div>
           <div style="${place(16 + index * 100, 116)}; box-sizing: border-box; width: 68px; height: 68px;
             border: 2px solid var(--pm-color-foreground); border-radius: ${radius + 4}px"></div>`,
      )
      const page = await open(browser, [contract], body.join(""))
      const picture = async (left: number, top: number) =>
        (await page.screenshot({ clip: { x: left, y: top, width: 80, height: 80 } })).toString("base64")
      for (const [index, radius] of Object.keys(radii).entries()) {
        const same = (await picture(10 + index * 100, 10)) === (await picture(10 + index * 100, 110))
        expect({ radius, same }).toEqual({ radius, same: true })
      }
      // And a part without the focus has none.
      await fill(page, [contract], '<button id="one" class="pm-card-mark"></button>')
      expect(await styles(page, "outline-style", "one")).toEqual(["none"])
    })

    test("a component inside another of its kind takes nothing from it", async () => {
      const page = await open(
        browser,
        [everyForm()],
        `<div class="pm-toggle-group pm-toggle-group-control" data-pressed="true" data-variant="ghost" data-state-disabled>
           <div id="outer" class="pm-toggle-group-face"></div>
           <div class="pm-toggle-group"><div id="inner" class="pm-toggle-group-face"></div>
             <div id="control" class="pm-toggle-group-control"></div></div>
         </div>`,
      )
      expect(await styles(page, "background-color", "outer", "inner")).toEqual([
        await colorOf(page, "--pm-color-primary-fill"),
        await colorOf(page, "--pm-color-background"),
      ])
      expect(await styles(page, "opacity", "control")).toEqual(["1"])
    })

    test("a part of an entry takes the states and the fields of its entry, and the options of the component", async () => {
      const contract = small("Tabs", {
        options: {
          variant: { type: "enum", values: ["pill", "line"], default: "pill" },
          disabled: { type: "boolean", default: false },
          items: {
            type: "list",
            entries: {
              item: { icon: { type: "icon" }, disabled: { type: "boolean", default: false } },
            },
          },
        },
        parts: {
          list: { opacity: { state: { rest: 1, disabled: 0.5 } } },
          tab: {
            opacity: { state: { rest: 1, disabled: 0.5 } },
            width: { disabled: { true: 10, false: 20 } },
            minWidth: { icon: { set: 3, unset: 4 } },
            maxWidth: { variant: { pill: 300, line: 400 } },
          },
        },
      })
      const page = await open(
        browser,
        [contract],
        `<div class="pm-tabs pm-tabs-list" id="list" data-variant="line" data-disabled="true" data-state-disabled>
           <div data-entry="item" class="pm-tabs-tab" id="on" data-icon="set"></div>
           <div data-entry="item" data-disabled="true" data-state-disabled><div class="pm-tabs-tab" id="off"></div></div>
         </div>`,
      )
      expect(await styles(page, "opacity", "list", "on", "off")).toEqual(["0.5", "1", "0.5"])
      expect(await styles(page, "width", "on", "off")).toEqual(["20px", "10px"])
      expect(await styles(page, "min-width", "on", "off")).toEqual(["3px", "4px"])
      expect(await styles(page, "max-width", "on", "off")).toEqual(["400px", "400px"])
    })

    test("each stylesheet of design/components/ is read whole", async () => {
      const page = await open(browser, [], "")
      for (const contract of kit()) {
        const css = lookOf(contract, "look.css")
        // What stands in the text, rule by rule, and what the browser kept of it.
        const written = [...css.matchAll(/\{\n((?: +[\w-]+: [^\n]*;\n)+)/g)].map(([, inside]) =>
          [...inside!.matchAll(/^ +([\w-]+):/gm)].map(([, property]) => property!),
        )
        // The smallest component has one part with one value.
        expect(written.length).toBeGreaterThan(0)
        const dropped = await page.evaluate(
          ([css, written]) => {
            const sheet = new CSSStyleSheet()
            sheet.replaceSync(css)
            const kept: CSSStyleDeclaration[] = []
            const visit = (rules: CSSRuleList) => {
              for (const rule of rules) {
                if (rule instanceof CSSStyleRule) kept.push(rule.style)
                if ("cssRules" in rule) visit(rule.cssRules as CSSRuleList)
              }
            }
            visit(sheet.cssRules)
            if (kept.length !== written.length) return [`${kept.length} rules of ${written.length}`]
            return written.flatMap((names, index) =>
              names.filter((name) => kept[index]!.getPropertyValue(name) === ""),
            )
          },
          [css, written] as const,
        )
        expect({ name: contract.name, dropped }).toEqual({ name: contract.name, dropped: [] })
      }
    })
  })

test("a phone takes the sizes for a pointer too", async ({ playwright }) => {
  const browser = await playwright.chromium.launch()
  try {
    const context = await browser.newContext({ ...playwright.devices["Pixel 7"] })
    const page = await context.newPage()
    await fill(page, [everyForm()], '<div id="one" class="pm-toggle-group-control"></div>')
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true)
    expect(await styles(page, "min-height", "one")).toEqual(["40px"])
  } finally {
    await browser.close()
  }
})
