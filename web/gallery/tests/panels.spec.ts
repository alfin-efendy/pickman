// What an open panel owes to the page around it: which of several is in front, what counts as a press outside, and
// that it hears of all that happens to its trigger. The other tests of a Popover stand in popover.spec.ts.

import type { Page } from "@playwright/test"

import { draw, events, expect, set, settle, test, wait } from "./controls/controls"
import { focusedPart, isThere, key, press, WINDOW } from "./controls/on-a-popover"
import type { Stage } from "./runner/page"

declare const stage: Stage

/** The panel that lies in front near the lower end of another one, whether it takes a press or not. */
const inFrontAt = (page: Page, part: string) =>
  page.evaluate((part) => {
    for (const layer of document.querySelectorAll<HTMLElement>("[inert]")) layer.inert = false
    const { right, bottom } = stage.partCalled(part)!.getBoundingClientRect()
    const panel = document.elementFromPoint(right - 12, bottom - 12)?.closest("[role=dialog]")
    return panel?.getAttribute("aria-label")
  }, part)

test.describe("the panel that has opened last", () => {
  const WIDE = { width: 900, height: 400 }

  test("is in front, takes Escape and has the focus, also when it turned round on its way out", async ({
    open,
  }) => {
    for (const name of ["one", "two"] as const) {
      const all = { one: true, two: true, three: true }
      await open("three-popovers", { window: WIDE, with: all }, async (page) => {
        expect(await inFrontAt(page, `${name}.panel`)).toBe("three")
        await set(page, { [name]: false })
        await wait(page, 32)
        await set(page, { [name]: true })
        await settle(page)
        expect(await inFrontAt(page, `${name}.panel`)).toBe(name)
        expect(await focusedPart(page)).toBe(`${name}.first`)
        await key(page, "Escape")
        await settle(page)
        expect(await events(page)).toEqual([["onPress", `${name} false`]])
        expect(await isThere(page, "three.panel")).toBe(true)
        await key(page, "Escape")
        expect((await events(page)).slice(1)).toEqual([["onPress", "three false"]])
      })
    }
  })

  test("is in front of one that is on its way out, too", async ({ open }) => {
    await open("three-popovers", { window: WIDE, with: { one: true, two: true } }, async (page) => {
      await set(page, { one: false })
      await wait(page, 16)
      await set(page, { two: false })
      await wait(page, 16)
      await set(page, { one: true })
      expect(await isThere(page, "two.panel")).toBe(true)
      expect(await inFrontAt(page, "one.panel")).toBe("one")
    })
  })

  test("takes along to the front what leaves in it, and comes back without that", async ({ open }) => {
    const given = { one: true, two: true, three: true, isNested: true }
    await open("three-popovers", { window: WIDE, with: given }, async (page) => {
      await set(page, { one: false })
      await wait(page, 32)
      await set(page, { one: true })
      expect(await inFrontAt(page, "inner.panel")).toBe("Inner")
      await settle(page)
      expect(await isThere(page, "inner.panel")).toBe(false)
      expect(await inFrontAt(page, "one.panel")).toBe("one")
      expect(await focusedPart(page)).toBe("one.first")
      await key(page, "Escape")
      expect(await events(page)).toEqual([
        ["onPress", "inner false"],
        ["onPress", "one false"],
      ])
    })
  })

  test("comes to the front without a change of the focus or of what is scrolled in it", async ({ open }) => {
    // A dialog opens below the panel, which is therefore brought to the front again.
    await open("two-panels", { window: WINDOW, with: { first: true, kind: "dialog" } }, async (page) => {
      await page.evaluate(() => {
        const area = document.createElement("div")
        area.id = "area"
        area.style.cssText = "height: 60px; overflow: auto"
        area.innerHTML = '<div style="height: 900px"></div>'
        const wantsFocus = document.createElement("input")
        wantsFocus.autofocus = true
        stage.partCalled("control")!.append(area, wantsFocus)
        area.scrollTop = 200
      })
      await page.locator("[data-part=other]").focus()
      await set(page, { second: true })
      expect(await focusedPart(page)).toBe("other")
      expect(await page.evaluate(() => document.getElementById("area")!.scrollTop)).toBe(200)
    })
  })
})

test.describe("a press outside", () => {
  /** Presses what a selector finds in the root of the test, also in a closed one. */
  async function pressIn(page: Page, selector: string) {
    const at = await page.evaluate(async (selector) => {
      const { root, isFilled } = window as never as { root: ShadowRoot; isFilled: Promise<void> }
      await isFilled
      await stage.settle()
      const { left, top, width, height } = root.querySelector(selector)!.getBoundingClientRect()
      return [left + width / 2, top + height / 2] as const
    }, selector)
    await page.mouse.click(...at)
    await settle(page)
  }

  for (const mode of ["open", "closed"] as const)
    for (const depth of [1, 2] as const)
      test(`is told from one inside in ${depth === 1 ? "a shadow root" : "a root in another one"}: ${mode}`, async ({
        open,
      }) => {
        const [control, first] = ["[data-part=control]", "[data-part=first]"]
        await open("popover-in-shadow-roots", { window: WINDOW, with: { mode, depth } }, async (page) => {
          const told = async (...values: [string, unknown][]) => expect(await events(page)).toEqual(values)
          await pressIn(page, control)
          await told(["onPress", true])
          await pressIn(page, first)
          await told(["onPress", true], ["onOther", "first"])
          await pressIn(page, control)
          await told(["onPress", true], ["onOther", "first"], ["onPress", false])
          await pressIn(page, control)
          // Another control in the same root gets its press.
          await pressIn(page, "[data-part=other]")
          await pressIn(page, control)
          await press(page, "other")
          await settle(page)
          expect((await events(page)).slice(3)).toEqual([
            ["onPress", true],
            ["onPress", false],
            ["onOther", "before"],
            ["onPress", true],
            ["onPress", false],
          ])
        })
      })

  test("on what holds a closed root closes the panel in there, whatever the application stops", async ({
    open,
  }) => {
    for (const isStopped of [false, true])
      await open("popover-in-shadow-roots", { window: WINDOW, with: { mode: "closed" } }, async (page) => {
        await pressIn(page, "[data-part=control]")
        const at = await page.evaluate((isStopped) => {
          const { host } = (window as never as { root: ShadowRoot }).root
          if (isStopped) host.addEventListener("pointerdown", (event) => event.stopPropagation())
          const { bottom } = host.getBoundingClientRect()
          return [560, bottom - 10] as const
        }, isStopped)
        await page.mouse.click(...at)
        await settle(page)
        expect(await events(page)).toEqual([
          ["onPress", true],
          ["onPress", false],
        ])
      })
  })

  test("closes one panel, also where an inner one stands in a closed root", async ({ open }) => {
    const twice = { mode: "closed", inside: "popover" }
    await open("popover-in-shadow-roots", { window: WINDOW, with: twice }, async (page) => {
      await pressIn(page, "[data-part=control]")
      await pressIn(page, "[data-use=inner] [data-part=control]")
      await pressIn(page, "[data-use=inner] [data-part=first]")
      await press(page, "other")
      await settle(page)
      const closed = [
        ["onPress", true],
        ["onPress", "inner true"],
        ["onPress", "inner false"],
      ]
      expect(await events(page)).toEqual(closed)
      await key(page, "Escape")
      expect(await events(page)).toEqual([...closed, ["onPress", false]])
    })
    for (const mode of ["open", "closed"])
      await open(
        "popover-in-shadow-roots",
        { window: WINDOW, with: { mode, isInAPanel: true } },
        async (page) => {
          await press(page, "control")
          await settle(page)
          await pressIn(page, "[data-part=control]")
          await pressIn(page, "[data-part=first]")
          await press(page, "other")
          await settle(page)
          const closed = [
            ["onPress", "outer true"],
            ["onPress", true],
            ["onPress", false],
          ]
          expect(await events(page), mode).toEqual(closed)
          await key(page, "Escape")
          expect(await events(page), mode).toEqual([...closed, ["onPress", "outer false"]])
        },
      )
  })

  test("may be one on a link, which stands in a line and scrolls nothing", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await page.evaluate(() => {
        const text = document.createElement("p")
        text.innerHTML = 'Read <a href="#there" id="link" style="overflow: auto">what it does</a>.'
        text.style.cssText = "position: absolute; left: 20px; top: 300px"
        document.body.append(text)
      })
      await press(page, "control")
      await settle(page)
      await page.click("#link")
      await settle(page)
      expect((await events(page)).slice(1)).toEqual([["onPress", false]])
    })
  })

  /** Puts a frame there, from this page or from another one. Gives a point in it. */
  async function putFrame(page: Page, from: "this page" | "another page", into = "body") {
    await page.route("http://other.test/**", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><button>In there</button>" }),
    )
    await page.evaluate(
      async ([from, into]) => {
        const frame = document.createElement("iframe")
        frame.style.cssText = "width: 100px; height: 60px; border: 0; background: white"
        if (into === "body") frame.style.cssText += "; position: fixed; left: 0; top: 320px"
        if (from === "this page") frame.srcdoc = "<!doctype html><button>In there</button>"
        else frame.src = "http://other.test/"
        const isLoaded = new Promise((next) => (frame.onload = next))
        document.querySelector(into)!.append(frame)
        await isLoaded
      },
      [from, into] as const,
    )
    await draw(page)
    const box = (await page.locator("iframe").boundingBox())!
    return { x: box.x + 90, y: box.y + 45 }
  }

  const activeElement = (page: Page) => page.evaluate(() => document.activeElement?.tagName)

  for (const from of ["this page", "another page"] as const)
    test(`may be one into a frame, which keeps the focus: ${from}`, async ({ open }) => {
      await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
        const { x, y } = await putFrame(page, from)
        for (const part of ["control", "inner.control"]) {
          await press(page, part)
          await settle(page)
        }
        const start = [
          ["onPress", true],
          ["onPress", "inner true"],
        ]
        expect(await events(page)).toEqual(start)
        await page.mouse.click(x, y)
        await expect.poll(() => activeElement(page)).toBe("IFRAME")
        await settle(page)
        // One press closes one panel.
        await expect.poll(() => events(page)).toEqual([...start, ["onPress", "inner false"]])
        await settle(page)
        expect(await activeElement(page)).toBe("IFRAME")
        expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([true, false])
      })
    })

  test("is not one into a frame of the panel, nor a change to another window", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { height: 130 } }, async (page) => {
      await press(page, "control")
      await settle(page)
      const { x, y } = await putFrame(page, "this page", "[data-part=content]")
      await page.mouse.click(x, y)
      await expect.poll(() => activeElement(page)).toBe("IFRAME")
      await settle(page)
      await press(page, "first")
      expect(await focusedPart(page)).toBe("first")
      await page.evaluate(() => window.dispatchEvent(new Event("blur")))
      await settle(page)
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onOther", "first"],
      ])
    })
  })

  test("is not a Tab that leads into a frame of the page", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true } }, async (page) => {
      await putFrame(page, "this page")
      await page.locator("[data-part=after]").focus()
      await key(page, "Tab")
      await expect.poll(() => activeElement(page)).toBe("IFRAME")
      await settle(page)
      expect(await events(page)).toEqual([])
    })
  })

  test("on the trigger of an outer panel closes the inner one and then the outer one", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { inside: "popover" } }, async (page) => {
      for (const part of ["control", "inner.control", "control"]) {
        await press(page, part)
        await settle(page)
      }
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", "inner true"],
        ["onPress", "inner false"],
        ["onPress", false],
      ])
      expect([await isThere(page), await isThere(page, "inner.panel")]).toEqual([false, false])
      expect(await focusedPart(page)).toBe("control")
    })
  })
})
