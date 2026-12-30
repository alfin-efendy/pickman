// What a reset of a form brings back, in the controls of the kit as in those of HTML: which form counts, and
// who has the last word when the application listens too.

import type { Page } from "@playwright/test"

import { draw, events, expect, test } from "./controls/controls"

const START = { text: "first", checked: false, where: "project" }

/** Each control of the kit that a form resets: how a user changes it, and what the application has then. */
const KINDS = {
  input: {
    change: (page: Page) => page.getByRole("textbox").fill("new"),
    changed: { text: "new" },
    sent: "new",
  },
  textarea: {
    change: (page: Page) => page.getByRole("textbox").fill("new"),
    changed: { text: "new" },
    sent: "new",
  },
  checkbox: {
    change: (page: Page) => page.getByRole("checkbox").click(),
    changed: { checked: true },
    sent: "on",
  },
  switch: {
    change: (page: Page) => page.getByRole("switch").click(),
    changed: { checked: true },
    sent: "on",
  },
  "radio-group": {
    change: (page: Page) => page.getByRole("radio", { name: "Everywhere" }).click(),
    changed: { where: "everywhere" },
    sent: "everywhere",
  },
}

/** What the binding of the application holds, and what the control itself shows. */
const states = async (page: Page) => {
  await draw(page)
  return await page.evaluate(() => {
    const it = document.querySelector<HTMLInputElement>("input:not([type=hidden]), textarea")
    const { text, checked, where } = JSON.parse(
      document.querySelector("output")!.textContent!,
    ) as typeof START
    return { text, checked, where, shown: it?.value }
  })
}
const start = (kind: string) => ({ ...START, shown: /input|textarea/.test(kind) ? START.text : undefined })

const reset = (page: Page, which: "owner" | "form around it") =>
  page.getByRole("button", { name: `Reset the ${which}` }).click()

for (const [kind, { change, changed, sent }] of Object.entries(KINDS))
  test.describe(`a ${kind} that belongs to a form`, () => {
    const now = () => ({ ...start(kind), ...changed, ...("text" in changed && { shown: changed.text }) })

    test("elsewhere on the page is reset by that one, sent with it, and not by the one around it", async ({
      open,
    }) => {
      await open("owned-elsewhere", { with: { kind } }, async (page) => {
        await change(page)
        expect(await states(page)).toEqual(now())
        const told = await events(page)
        expect(told).toHaveLength(1)
        await reset(page, "form around it")
        expect(await states(page)).toEqual(now())
        const sentWith = (form: string) =>
          page.evaluate(
            (id) => new FormData(document.querySelector<HTMLFormElement>(`#${id}`)!).get("it"),
            form,
          )
        expect([await sentWith("owner"), await sentWith("around")]).toEqual([sent, null])
        await reset(page, "owner")
        expect(await states(page)).toEqual(start(kind))
        // As with a control of HTML, nobody is told of a reset.
        expect(await events(page)).toEqual(told)
      })
    })

    for (const how of ["stopPropagation", "stopImmediatePropagation"] as const)
      test(`is reset when a listener of the form calls ${how}`, async ({ open }) => {
        await open("owned-elsewhere", { with: { kind } }, async (page) => {
          await page.evaluate(
            (how) => document.querySelector("#owner")!.addEventListener("reset", (event) => event[how]()),
            how,
          )
          await change(page)
          await reset(page, "owner")
          expect(await states(page)).toEqual(start(kind))
        })
      })

    test("keeps its state when the application refuses the reset, also at the very end", async ({ open }) => {
      for (const where of ["#owner", "body", "window"])
        await open("owned-elsewhere", { with: { kind } }, async (page) => {
          await change(page)
          // It listens later than the control, and is the last one that the event reaches.
          await page.evaluate((where) => {
            const place = where === "window" ? window : document.querySelector(where)!
            place.addEventListener("reset", (event) => {
              event.preventDefault()
              event.stopPropagation()
            })
          }, where)
          await reset(page, "owner")
          expect(await states(page), where).toEqual(now())
        })
    })
  })

test("a script that resets a form finds the first text in the application right after it", async ({
  open,
}) => {
  await open("owned-elsewhere", { with: { kind: "input" } }, async (page) => {
    await page.getByRole("textbox").fill("new")
    const shown = await page.evaluate(async () => {
      document.querySelector<HTMLFormElement>("#owner")!.reset()
      await null
      return document.querySelector("output")!.textContent
    })
    expect(JSON.parse(shown!)).toEqual(START)
  })
})
