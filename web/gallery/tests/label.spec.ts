// What a Label gives to its control: its text as the name, for as long as both are there, and the focus.

import type { Page } from "@playwright/test"

import { draw, events, expect, middleOf, set, settle, styleOf, test } from "./controls/controls"
import { timesHeard } from "./controls/heard"

const NAME = "Named by the Label"
const OWN = "Its own label"

/** Each kind of control, and what it announces. */
const KINDS = [
  { kind: "switch", role: "checkbox" },
  { kind: "checkbox", role: "checkbox" },
  { kind: "radio-group", role: "radiogroup" },
  { kind: "toggle-group", role: "radiogroup" },
  { kind: "tabs", role: "tablist" },
  { kind: "toggle", role: "button" },
  { kind: "button", role: "button" },
] as const

const GROUPS = ["radio-group", "toggle-group", "tabs"]

const press = async (page: Page, part = "other") => {
  const { x, y } = await middleOf(page, part)
  await page.mouse.click(x, y)
  await draw(page)
}

const focused = (page: Page) =>
  page.evaluate(() => {
    const { activeElement } = document
    if (activeElement === document.body) return null
    return activeElement!.getAttribute("aria-label") ?? activeElement!.textContent!.trim()
  })

for (const { kind, role } of KINDS) {
  const isNamed = async (page: Page, name: string, when: string) => {
    await settle(page)
    await expect(page.getByRole(role, { name, exact: true }), when).toHaveCount(1)
  }

  test(`names its control through every change of it, ${kind}`, async ({ open }) => {
    await open(
      "labels",
      { with: { kind, own: { labelHidden: kind === "checkbox" || undefined } } },
      async (page) => {
        await isNamed(page, NAME, "at first")
        await press(page)
        await isNamed(page, NAME, "after a press on it")
        for (const own of [
          { disabled: true },
          { disabled: false },
          { "aria-describedby": "other" },
          { title: "Now" },
        ]) {
          await set(page, { own })
          await isNamed(page, NAME, JSON.stringify(own))
        }
        await set(page, { isNamed: false })
        await isNamed(page, OWN, "without the Label")
      },
    )
  })

  test(`names a control that comes later or once more, ${kind}`, async ({ open }) => {
    // A group that has no label of its own.
    const own = kind === "radio-group" || kind === "toggle-group" ? { label: undefined } : {}
    await open("labels", { with: { kind, own, isThere: false } }, async (page) => {
      expect(await timesHeard(page, NAME)).toBe(1)
      for (const time of ["later", "once more"]) {
        await set(page, { isThere: true })
        await isNamed(page, NAME, time)
        expect(await timesHeard(page, NAME), time).toBe(1)
        await set(page, { isThere: false })
        await settle(page)
        expect(await timesHeard(page, NAME), "without a control").toBe(1)
      }
    })
    await open("labels", { with: { kind, isNamed: false } }, async (page) => {
      await isNamed(page, OWN, "without a Label")
      await set(page, { isNamed: true })
      await isNamed(page, NAME, "the Label came later")
    })
  })

  test(`hands the name on when another one names the same control, ${kind}`, async ({ open }) => {
    await open("labels", { with: { kind, isNamedAgain: true } }, async (page) => {
      await isNamed(page, NAME, "both")
      expect(await timesHeard(page, "Named once more")).toBe(1)
      await set(page, { isNamed: false })
      await isNamed(page, "Named once more", "the other one")
      expect(await timesHeard(page, "Named once more")).toBe(1)
    })
  })

  test(`does nothing while it is disabled, and still names its control, ${kind}`, async ({ open }) => {
    await open("labels", { with: { kind, isOff: true } }, async (page) => {
      await press(page)
      await settle(page)
      expect(await focused(page)).toBe(null)
      expect(await events(page)).toEqual([])
      expect(await styleOf(page, "other", "opacity")).toEqual(["0.5"])
      await isNamed(page, NAME, "disabled")
      await set(page, { isOff: false })
      await press(page)
      expect(await focused(page)).not.toBe(null)
    })
  })

  test(`is read once, with its control, ${kind}`, async ({ open }) => {
    await open("labels", { with: { kind } }, async (page) => {
      await settle(page)
      expect(await timesHeard(page, NAME)).toBe(1)
      await set(page, { isThere: false })
      await settle(page)
      expect(await timesHeard(page, NAME)).toBe(1)
    })
  })
}

test("stays readable when its control cannot announce it", async ({ open, browserName }) => {
  await open("labels", { with: { kind: "button" } }, async (page) => {
    const control = page.locator("#it")
    for (const [attribute, value] of [
      ["style", "display: none"],
      ["inert", ""],
      ["aria-hidden", "true"],
      ["style", "visibility: hidden"],
    ] as const) {
      await control.evaluate((it, [key, value]) => it.setAttribute(key, value), [attribute, value] as const)
      await draw(page)
      // Playwright's snapshot includes inert elements. Only Chromium exposes the actual tree.
      expect(await page.locator(".pm-label").ariaSnapshot(), attribute).toContain(NAME)
      if (attribute !== "inert" || browserName === "chromium")
        expect(await timesHeard(page, NAME), attribute).toBe(1)
      await control.evaluate((it, key) => it.removeAttribute(key), attribute)
      await draw(page)
      expect(await timesHeard(page, NAME), `without ${attribute}`).toBe(1)
      await expect(page.getByRole("button", { name: NAME })).toHaveCount(1)
    }
    await control.evaluate((it) => {
      const other = document.createElement("span")
      other.id = it.id
      it.replaceWith(other)
    })
    await draw(page)
    expect(await timesHeard(page, NAME), "not a control").toBe(1)
  })
})

test("gives the focus of a group to its entry in the order of Tab, and changes nothing", async ({ open }) => {
  for (const kind of GROUPS)
    await open("labels", { with: { kind } }, async (page) => {
      await press(page)
      expect(await focused(page), kind).toContain("Balanced")
      expect(await events(page)).toEqual([])
      // The focus came from a press.
      expect(await page.locator("[data-state-focus]").count()).toBe(0)
      await page.keyboard.press("ArrowRight")
      await draw(page)
      expect(await focused(page)).toContain("Deep")
    })
})
