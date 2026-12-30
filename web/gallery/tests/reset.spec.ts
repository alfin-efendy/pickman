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

    test("a refusal of a second reset does not undo a first one that was stopped", async ({ open }) => {
      await open("owned-elsewhere", { with: { kind } }, async (page) => {
        await change(page)
        await page.evaluate(() => {
          const form = document.querySelector<HTMLFormElement>("#owner")!
          form.addEventListener("reset", (event) => event.stopImmediatePropagation(), { once: true })
          form.reset()
          form.addEventListener("reset", (event) => event.preventDefault(), { once: true })
          form.reset()
        })
        expect(await states(page)).toEqual(start(kind))
      })
    })

    test("a listener added on the way can still refuse the reset", async ({ open }) => {
      await open("owned-elsewhere", { with: { kind } }, async (page) => {
        await change(page)
        await page.evaluate(() => {
          const form = document.querySelector<HTMLFormElement>("#owner")!
          form.addEventListener("reset", () => {
            window.addEventListener("reset", (event) => event.preventDefault(), { once: true })
          })
          form.reset()
        })
        expect(await states(page)).toEqual(now())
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

for (const kind of ["input", "textarea"]) {
  test(`a ${kind} follows a change of form in the reset handler`, async ({ open }) => {
    await open("owned-elsewhere", { with: { kind } }, async (page) => {
      await page.getByRole("textbox").fill("new")
      const move = (from: string, to: string) =>
        page.evaluate(
          ([from, to]) => {
            const form = document.querySelector<HTMLFormElement>(`#${from}`)!
            const field = document.querySelector("input, textarea")!
            form.addEventListener("reset", () => field.setAttribute("form", to), { once: true })
            form.reset()
          },
          [from, to] as const,
        )
      await move("owner", "around")
      expect(await states(page)).toEqual({ ...START, text: "new", shown: "new" })
      await move("owner", "owner")
      expect(await states(page)).toEqual(start(kind))
    })
  })

  test(`a stopped reset does not take back the next edit in a ${kind}`, async ({ open }) => {
    await open("owned-elsewhere", { with: { kind } }, async (page) => {
      await page.getByRole("textbox").fill("new")
      await page.evaluate(() => {
        const form = document.querySelector<HTMLFormElement>("#owner")!
        form.addEventListener("reset", (event) => event.stopImmediatePropagation())
        form.reset()
        const field = document.querySelector<HTMLInputElement>("input, textarea")!
        field.value = "later"
        field.dispatchEvent(new Event("input", { bubbles: true }))
      })
      expect(await states(page)).toEqual({ ...START, text: "later", shown: "later" })
    })
  })
}

test("a stopped reset in a shadow root reaches both fields there and none elsewhere", async ({ open }) => {
  await open("in-shadow-roots", { with: { forms: true } }, async (page) => {
    const first = page.locator("#first")
    const second = page.locator("#second")
    const start = JSON.stringify(["harbour at example.com", "one\ntwo"])
    for (const host of [first, second]) {
      // Read the binding outside the form: a reset in WebKit replaces the text node of an output in it.
      await host.locator("output").evaluate((output) => output.setAttribute("form", ""))
      expect(await host.locator("output").textContent()).toBe(start)
      await host.locator("input").fill("new")
      await host.locator("textarea").fill("more")
      expect(await host.locator("output").textContent()).toBe(JSON.stringify(["new", "more"]))
    }
    await first.locator("form").evaluate((form: HTMLFormElement) => {
      form.addEventListener("reset", (event) => event.stopImmediatePropagation())
      form.reset()
    })
    await draw(page)
    expect(await first.locator("output").textContent()).toBe(start)
    expect(await second.locator("output").textContent()).toBe(JSON.stringify(["new", "more"]))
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
