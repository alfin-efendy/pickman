// What a case of Tabs cannot say: how a panel enters, the mark of the variant `line`, and where the focus
// goes from the list. What Tabs share with a Toggle Group stands in groups.spec.ts.

import type { Page } from "@playwright/test"

import { curveAt } from "../../svelte/src/behavior/curve"
import { springAt } from "../../svelte/src/behavior/spring"
import { curves, springs } from "../../svelte/src/tokens/values"
import { boxOf, colorOf, draw, set, settle, styleOf, wait } from "./controls/controls"
import { expect, test } from "./runner/kit-test"

const items = [
  { value: "general", label: "General" },
  { value: "model", label: "Model" },
  { value: "permissions", label: "Permissions" },
]
const settings = { fixture: "settings", with: { label: "Settings", items, value: "general" } }

const panels = (page: Page) =>
  page
    .getByRole("tabpanel", { includeHidden: true })
    .evaluateAll((all) => all.map((panel) => panel.getAttribute("data-part")))

/** How far the panel is from its place, and its opacity. */
const panelNow = async (page: Page, part: string) => {
  const [transform, opacity] = await styleOf(page, part, "transform", "opacity")
  const y = transform === "none" ? 0 : Number(transform!.match(/[-\d.]+(?=\))/)![0])
  return { y, opacity: Number(opacity) }
}

test("a new panel enters from 4 below in 200 ms, and the old one is gone at once", async ({ open }) => {
  await open("Tabs", settings, async (page) => {
    expect(await panelNow(page, "panel/general")).toEqual({ y: 0, opacity: 1 })
    await page.keyboard.press("Tab")
    await page.keyboard.press("End")
    await draw(page)
    expect(await panels(page)).toEqual(["panel/permissions"])
    expect(await panelNow(page, "panel/permissions")).toEqual({ y: 4, opacity: 0 })
    await wait(page, 100)
    const share = curveAt(curves.out, 0.5)
    const half = await panelNow(page, "panel/permissions")
    expect(half.opacity).toBeCloseTo(share, 2)
    expect(half.y).toBeCloseTo(4 * (1 - share), 2)
    await wait(page, 100)
    expect(await panelNow(page, "panel/permissions")).toEqual({ y: 0, opacity: 1 })
  })
})

test("under reduced motion a new panel only fades in", async ({ open }) => {
  await open("Tabs", { ...settings, motion: "reduced" }, async (page) => {
    await set(page, { value: "model" })
    expect(await panelNow(page, "panel/model")).toEqual({ y: 0, opacity: 0 })
    await wait(page, 100)
    expect((await panelNow(page, "panel/model")).opacity).toBeCloseTo(curveAt(curves.out, 0.5), 2)
  })
})

test("the variant line has a line along its lower edge only, on which the mark glides", async ({ open }) => {
  const line = { ...settings, with: { ...settings.with, variant: "line" } }
  await open("Tabs", line, async (page) => {
    const list = await boxOf(page, "list")
    expect(list.height).toBe(44)
    expect(await styleOf(page, "list", "box-shadow", "background-color", "border-bottom-width")).toEqual([
      "none",
      "rgba(0, 0, 0, 0)",
      "0px",
    ])
    expect(await boxOf(page, "listLine")).toEqual({ ...list, top: list.bottom - 1, height: 1 })
    expect(await styleOf(page, "listLine", "background-color")).toEqual([await colorOf(page, "border")])
    expect(await styleOf(page, "mark", "background-color")).toEqual([await colorOf(page, "primary-outline")])
    const [from, to] = [await boxOf(page, "tab/general"), await boxOf(page, "tab/permissions")]
    expect(await boxOf(page, "mark")).toEqual({ ...from, top: list.bottom - 1, height: 1 })
    await set(page, { value: "permissions" })
    await wait(page, 100)
    const on = (position: number, target: number) =>
      springAt(springs.pill, { position, target, speed: 0 }, 100).position
    const mark = await boxOf(page, "mark")
    expect(mark.left).toBeCloseTo(on(from.left, to.left), 1)
    expect(mark.width).toBeCloseTo(on(from.width, to.width), 1)
    expect(mark).toMatchObject({ top: list.bottom - 1, height: 1 })
    await settle(page)
    expect((await boxOf(page, "mark")).left).toBeCloseTo(to.left, 1)
    expect(await page.locator("[data-part^=pill], [data-part^=chosenText]").count()).toBe(0)
  })
})

test("the panel stands 24 below the list, and 16 in a window of less than 640", async ({ open }) => {
  for (const variant of ["pill", "line"])
    for (const [width, gap] of [
      [640, 24],
      [639, 16],
    ] as const)
      await open(
        "Tabs",
        { ...settings, with: { ...settings.with, variant }, window: { width, height: 400 } },
        async (page) => {
          const [list, panel] = [await boxOf(page, "list"), await boxOf(page, "panel/general")]
          expect(panel.top - list.bottom, `${variant} at ${width}`).toBeCloseTo(gap, 1)
        },
      )
})

test("only the chosen panel is drawn, and it is named by its tab", async ({ open }) => {
  await open("Tabs", settings, async (page) => {
    expect(await panels(page)).toEqual(["panel/general"])
    await expect(page.getByRole("tabpanel", { name: "General" })).toBeVisible()
    // A tab leads only to a panel that is there.
    const leads = await page
      .getByRole("tab")
      .evaluateAll((tabs) =>
        tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls") ?? "")?.role ?? null),
      )
    expect(leads).toEqual(["tabpanel", null, null])
    await set(page, { value: "model" })
    expect(await panels(page)).toEqual(["panel/model"])
    await expect(page.getByRole("tabpanel", { name: "Model" })).toBeAttached()
  })
})

test("the panel takes the focus and shows its line only where nothing in it can", async ({ open }) => {
  const focus = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("data-part"))
  await open("Tabs", settings, async (page) => {
    await page.keyboard.press("Tab")
    await page.keyboard.press("Tab")
    await draw(page)
    expect(await focus(page)).toBe("panel/general")
    await expect(page.getByRole("tabpanel", { name: "General", exact: true })).toBeFocused()
    expect(
      await styleOf(
        page,
        "panel/general",
        "outline-style",
        "outline-width",
        "outline-offset",
        "outline-color",
      ),
    ).toEqual(["solid", "2px", "2px", await colorOf(page, "ring")])
    // A press gives it the focus without the line.
    await page.getByRole("tab", { name: "General" }).focus()
    const { left, top } = await boxOf(page, "panel/general")
    await page.mouse.click(left + 5, top + 5)
    await draw(page)
    expect(await styleOf(page, "panel/general", "outline-style")).toEqual(["none"])
  })
  await open("Tabs", { ...settings, with: { ...settings.with, value: "model" } }, async (page) => {
    await page.keyboard.press("Tab")
    await page.keyboard.press("Tab")
    await draw(page)
    expect(await focus(page)).toBe("control")
    await expect(page.getByRole("button", { name: "Replace" })).toBeFocused()
    // The Button is disabled, and nothing else is there.
    await page
      .getByRole("button", { name: "Replace" })
      .evaluate((it: HTMLButtonElement) => (it.disabled = true))
    await draw(page)
    await expect(page.getByRole("tabpanel")).toHaveAttribute("tabindex", "0")
  })
})

test("a chosen tab that is disabled stays chosen, and its pill is dimmed with it", async ({ open }) => {
  const off = items.map((item) => ({ ...item, disabled: item.value === "general" }))
  await open("Tabs", { ...settings, with: { ...settings.with, items: off } }, async (page) => {
    expect(await panels(page)).toEqual(["panel/general"])
    expect(await styleOf(page, "tab/general", "opacity")).toEqual(["0.5"])
    expect(await boxOf(page, "pill")).toEqual(await boxOf(page, "tab/general"))
  })
})

test("a value with a space in it names its panel too", async ({ open }) => {
  const spaced = items.map((item) => ({ ...item, value: `the ${item.value}` }))
  await open("Tabs", { with: { label: "Settings", items: spaced } }, async (page) => {
    await expect(page.getByRole("tabpanel", { name: "General" })).toBeAttached()
  })
})
