// What an open panel owes to the page around it: which of several is in front, what counts as a press outside, and
// that it hears of all that happens to its trigger. The other tests of a Popover stand in popover.spec.ts.

import type { Page } from "@playwright/test"

import { boxOf, draw, events, expect, set, settle, test, wait, type Box } from "./controls/controls"
import {
  APART,
  expectInPlace,
  focusedPart,
  isThere,
  key,
  near,
  placeOf,
  press,
  SIDES,
  WINDOW,
  type Side,
} from "./controls/on-a-popover"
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

  test("stays that when the application changes something about another one", async ({ open }) => {
    await open("two-panels", { window: WINDOW, with: { first: true, kind: "panel" } }, async (page) => {
      await set(page, { first: false })
      await wait(page, 32)
      await set(page, { second: true })
      await wait(page, 32)
      await set(page, { first: true })
      await key(page, "Escape")
      expect(await events(page)).toEqual([["onPress", "first escape"]])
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

test.describe("what the page does to the trigger", () => {
  const openByKey = async (page: Page) => {
    await page.locator("[data-part=control]").focus()
    await key(page, "Enter")
    await settle(page)
  }

  /** What an application may do to an element of its page, by its own scripts and beside Svelte. */
  const change = (page: Page, selector: string, does: "hide" | "make invisible" | "skip" | "remove") =>
    page.evaluate(
      ([selector, does]) => {
        const element = document.querySelector<HTMLElement>(selector)!
        if (does === "hide") element.style.display = "none"
        else if (does === "make invisible") element.style.visibility = "hidden"
        else if (does === "skip") element.style.setProperty("content-visibility", "hidden")
        else element.remove()
      },
      [selector, does] as const,
    )

  for (const [name, selector, does] of [
    ["is made invisible", "[data-part=control]", "make invisible"],
    ["is hidden", "[data-part=control]", "hide"],
    ["is taken out of the page", "[data-part=trigger]", "remove"],
    ["stands in something that is hidden", ".place", "hide"],
    ["stands in something that is made invisible", ".place", "make invisible"],
    ["stands in something whose content is skipped", ".place", "skip"],
    ["is taken out of the page with all of the Popover", ".place", "remove"],
    ["is left without the layer", "[popover]", "remove"],
    ["is left without the panel", "[data-part=panel]", "remove"],
  ] as const)
    test(`the panel closes and says so once when the trigger ${name}`, async ({ open }) => {
      await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
        await openByKey(page)
        await change(page, selector, does)
        await draw(page)
        const told = [
          ["onPress", true],
          ["onPress", false],
        ]
        expect(await events(page)).toEqual(told)
        // Nothing else that happens on the page asks a second time.
        await page.evaluate(() => (document.body.title = "Another one"))
        await settle(page)
        expect(await isThere(page)).toBe(false)
        expect(await focusedPart(page)).toBe("BODY")
        // It has left the stack, so the key is that of the page again.
        await page.evaluate(() => {
          const say = (event: Event) =>
            queueMicrotask(() => (document.body.title = String(event.defaultPrevented)))
          window.addEventListener("keydown", say)
        })
        await key(page, "Escape")
        expect(await page.evaluate(() => document.body.title)).toBe("false")
        expect(await events(page)).toEqual(told)
      })
    })

  /** Takes an element out and puts it in again in one turn, as a list does that is sorted. */
  const move = (page: Page, selector: string) =>
    page.evaluate((selector) => {
      const element = document.querySelector(selector)!
      element.parentElement!.append(element)
    }, selector)

  test("a panel stays open, in its place and with the focus when the application moves it", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await openByKey(page)
      await key(page, "Tab")
      expect(await focusedPart(page)).toBe("second")
      await move(page, ".place")
      expect(await focusedPart(page)).toBe("second")
      await settle(page)
      expect(await page.evaluate(() => stage.isSeen("panel"))).toBe(true)
      await expectInPlace(page, "bottom")
      expect(await focusedPart(page)).toBe("second")
      expect(await events(page)).toEqual([["onPress", true]])
    })
  })

  test("and what has the focus far down in it can still be seen then", async ({ open }) => {
    await open("popover-with-a-field", { window: WINDOW, with: { what: "far apart" } }, async (page) => {
      await openByKey(page)
      await key(page, "Tab")
      expect(await focusedPart(page)).toBe("second")
      await page.evaluate(() => {
        const popover = document.querySelector(".pm-popover")!
        popover.parentElement!.append(popover)
      })
      await settle(page)
      expect(await focusedPart(page)).toBe("second")
      const [panel, second] = [await boxOf(page, "panel"), await boxOf(page, "second")]
      expect(second.top).toBeGreaterThanOrEqual(panel.top)
      expect(second.bottom).toBeLessThanOrEqual(panel.bottom)
    })
  })

  test("nor does it close one that stands in it, which lies in front of it as before", async ({ open }) => {
    const given = { open: true, inside: "popover", innerOpen: true, left: 100, width: 280 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      for (const selector of [".place", "[data-use=inner]"]) {
        await move(page, selector)
        await settle(page)
        expect(await events(page), selector).toEqual([])
        expect(await inFrontAt(page, "inner.panel"), selector).toBe("More")
      }
      await key(page, "Escape")
      expect(await events(page)).toEqual([["onPress", "inner false"]])
    })
  })

  test("nor does it change which of several is in front", async ({ open }) => {
    const given = { one: true, two: true, three: true }
    await open("three-popovers", { window: { width: 900, height: 400 }, with: given }, async (page) => {
      await set(page, { one: false })
      await wait(page, 16)
      await set(page, { one: true })
      await settle(page)
      for (const selector of ["[data-use=one]", "[data-use=three]", "#all"]) {
        await move(page, selector)
        await settle(page)
        // The boxes have changed their places, and the panel of the first one still covers a piece of the others.
        const order = await page.evaluate(() => {
          const panels = [...document.querySelectorAll<HTMLElement>("[role=dialog]")]
          const [left, right] = [
            Math.max(...panels.map((one) => one.getBoundingClientRect().left)),
            Math.min(...panels.map((one) => one.getBoundingClientRect().right)),
          ]
          const there = document.elementsFromPoint((left + right) / 2, 130)
          const names = there.map((one) => one.closest("[role=dialog]")?.getAttribute("aria-label"))
          return [...new Set(names.filter(Boolean))]
        })
        expect(order, selector).toEqual(["one", "three", "two"])
      }
      for (let time = 0; time < 3; time++) await key(page, "Escape")
      expect(await events(page)).toEqual(["one", "three", "two"].map((name) => ["onPress", `${name} false`]))
    })
  })

  test("moving a panel into a closed root does not bring it in front of the one with the focus", async ({
    open,
  }) => {
    const given = { one: true, two: true }
    await open("three-popovers", { window: { width: 900, height: 400 }, with: given }, async (page) => {
      await set(page, { three: true })
      await settle(page)
      expect(await focusedPart(page)).toBe("three.first")
      await page.evaluate(async () => {
        const host = document.body.appendChild(document.createElement("div"))
        host.style.cssText = "position: absolute; top: 20px; left: 20px"
        const root = host.attachShadow({ mode: "closed" })
        for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
          root.append(style.cloneNode(true))
        await Promise.all(
          [...root.querySelectorAll("link")].map((link) => new Promise((next) => (link.onload = next))),
        )
        root.append(document.querySelector("[data-use=one]")!)
      })
      await settle(page)
      expect(await focusedPart(page)).toBe("three.first")
      await key(page, "Escape")
      expect(await events(page)).toEqual([["onPress", "three false"]])
      await key(page, "Escape")
      expect((await events(page)).slice(1)).toEqual([["onPress", "two false"]])
    })
  })

  test("a panel that is moved into a shadow root still knows its presses from those outside", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: { left: 140 } }, async (page) => {
      await openByKey(page)
      const at = await page.evaluate(async () => {
        const host = document.createElement("div")
        document.body.append(host)
        const root = host.attachShadow({ mode: "closed" })
        for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
          root.append(style.cloneNode(true))
        const links = [...root.querySelectorAll("link")]
        const look = Promise.all(links.map((link) => new Promise((next) => (link.onload = next))))
        const first = stage.partCalled("first")!
        await look
        root.append(document.querySelector(".place")!)
        await stage.settle()
        const { left, top, width, height } = first.getBoundingClientRect()
        return [left + width / 2, top + height / 2] as const
      })
      await page.mouse.click(...at)
      await settle(page)
      expect((await events(page)).slice(1)).toEqual([["onOther", "first"]])
      await page.mouse.click(560, 380)
      await settle(page)
      expect((await events(page)).slice(2)).toEqual([["onPress", false]])
    })
  })

  /** Adds to the style of an element, and lets the browser draw it. */
  const style = async (page: Page, selector: string, css: string) => {
    await page.evaluate(
      ([selector, css]) => void (document.querySelector<HTMLElement>(selector)!.style.cssText += css),
      [selector, css] as const,
    )
    await draw(page)
  }

  test("a panel follows it wherever it goes, step by step", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, left: 60, top: 140 } }, async (page) => {
      for (const x of [120, 150, 151, 20, 23]) {
        await style(page, ".place", `; transform: translateX(${x}px)`)
        const { trigger, panel } = await expectInPlace(page, "bottom")
        expect(near(trigger.left, 60 + x)).toBe(true)
        expect(near(panel.left, trigger.left), `${x}: ${panel.left}`).toBe(true)
      }
    })
  })

  test("also when a rule of a stylesheet moves it, and nothing on the page tells of that", async ({
    open,
  }) => {
    await open("a-popover", { window: WINDOW, with: { open: true, left: 60, top: 140 } }, async (page) => {
      const rule = (css: string) =>
        page.evaluate((css) => {
          const { host = new CSSStyleSheet() } = window as never as { host?: CSSStyleSheet }
          Object.assign(window, { host })
          if (!document.adoptedStyleSheets.includes(host)) document.adoptedStyleSheets.push(host)
          host.replaceSync(css)
        }, css)
      const follows = async (x: number) => {
        await expect
          .poll(async () => {
            await draw(page)
            const { trigger, panel, distance } = await placeOf(page)
            const isAlong = near(panel.left, trigger.left) && near(distance, APART)
            return isAlong ? Math.round(trigger.left) : NaN
          })
          .toBe(60 + x)
      }
      await rule(".place { transform: translateX(80px) }")
      await follows(80)
      // The size of what stands in the panel tells it first, and then only the trigger moves again.
      await rule(".place { transform: translateX(300px) } [data-part=content] { padding-top: 9px }")
      await follows(300)
      await rule(".place { transform: translateX(320px) } [data-part=content] { padding-top: 9px }")
      await follows(320)
    })
  })

  test("a panel taken away as the trigger leaves the window stops following it", async ({ open }) => {
    await open("a-popover", { window: WINDOW }, async (page) => {
      const left = await page.evaluate(async () => {
        const sheet = new CSSStyleSheet()
        document.adoptedStyleSheets.push(sheet)
        // An application takes the component away in its own observer. The browser may still be about to
        // tell the panel of that very same move.
        const gone = new Promise<ReturnType<typeof stage.close>>((resolve) => {
          const watch = new IntersectionObserver(
            ([entry]) => {
              if (entry!.isIntersecting) return
              watch.disconnect()
              resolve(stage.close())
            },
            { root: document },
          )
          watch.observe(stage.partCalled("trigger")!)
        })
        await stage.set({ open: true })
        await stage.settle()
        if (!stage.isSeen("panel")) throw new Error("the panel never opened")
        sheet.replaceSync(".place { transform: translateX(1000px) }")
        return await gone
      })
      expect(left).toEqual({ timers: false, frames: false })
      expect(await events(page)).toEqual([])
      expect(await isThere(page)).toBe(false)
    })
  })

  test("also while an area hides some of it or all of it", async ({ open }) => {
    // What is hidden: nothing, a half, and everything.
    for (const scrolled of [0, 150, 200])
      await open(
        "a-popover",
        { window: WINDOW, with: { open: true, left: 60, top: 130, area: 200 } },
        async (page) => {
          const follows = async (what: string) => {
            const { panel, trigger, distance } = await placeOf(page)
            const isAlong = near(panel.left, trigger.left) && near(distance, APART)
            expect(isAlong, `${scrolled}, ${what}: ${JSON.stringify({ panel, trigger })}`).toBe(true)
          }
          await page.evaluate((top) => {
            const area = document.querySelector<HTMLElement>(".area")!
            area.style.overflow = "hidden"
            area.scrollTop = top
          }, scrolled)
          await draw(page)
          await follows("scrolled")
          await style(page, ".place", "; transform: translateX(90px)")
          await follows("moved")
          await style(page, ".place", "; transform: translateX(93px)")
          await follows("moved a little")
        },
      )
  })

  test("also when only the browser knows that something above it has got another size", async ({ open }) => {
    await open(
      "a-popover",
      { window: { width: 600, height: 700 }, with: { open: true, left: 60, top: 0, area: 100 } },
      async (page) => {
        // All of it is hidden, so that nothing but the change itself can tell.
        await page.evaluate(() => {
          const place = document.querySelector<HTMLElement>(".place")!
          place.style.cssText = "position: relative; margin-top: 120px; margin-left: 60px"
          const above = `<img id="image" style="display: block">
            <textarea id="field" style="display: block; field-sizing: content"></textarea>`
          place.insertAdjacentHTML("beforebegin", above)
          document.querySelector<HTMLElement>(".area")!.style.overflow = "hidden"
        })
        await draw(page)
        const goesDown = async (what: string, change: () => Promise<unknown>) => {
          const { top } = (await placeOf(page)).trigger
          await change()
          await draw(page)
          const { trigger, distance } = await placeOf(page)
          expect(trigger.top, what).toBeGreaterThan(top + 20)
          expect(near(distance, APART), `${what}: ${distance}`).toBe(true)
        }
        await goesDown("an image", () =>
          page.evaluate(async () => {
            const image = document.querySelector<HTMLImageElement>("#image")!
            const drawing = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"/>'
            const isLoaded = new Promise((next) => image.addEventListener("load", next))
            image.src = URL.createObjectURL(new Blob([drawing], { type: "image/svg+xml" }))
            await isLoaded
          }),
        )
        await goesDown("a text", () => page.locator("#field").fill("one\ntwo\nthree\nfour"))
      },
    )
  })

  test("a high panel costs a page that scrolls no more than a low one", async ({ open, browserName }) => {
    test.skip(browserName !== "chromium", "only Chromium counts how often it lays out a page")
    const layouts = (height: number) =>
      open(
        "a-popover",
        { window: WINDOW, with: { open: true, left: 220, top: 150, page: 3000, height } },
        async (page) => {
          const session = await page.context().newCDPSession(page)
          await session.send("Performance.enable")
          const count = async () => {
            const { metrics } = await session.send("Performance.getMetrics")
            return metrics.find(({ name }) => name === "LayoutCount")!.value
          }
          const before = await count()
          await page.evaluate(async () => {
            for (let step = 1; step <= 30; step++) {
              scrollTo(0, step * 2)
              await stage.draw()
            }
          })
          return (await count()) - before
        },
      )
    const [low, high] = [await layouts(60), await layouts(900)]
    expect(low).toBeLessThanOrEqual(31)
    expect(high).toBeLessThanOrEqual(31)
  })
})

/** The page of a server, once its scripts have taken it over. Its time is that of the browser. */
test.describe("in the time of the browser", () => {
  /** How far the panel is at most from where it belongs, in the frames that are drawn in so many ms. */
  const farthest = (page: Page, ms: number) =>
    page.evaluate(async (ms) => {
      const [trigger, panel] = ["trigger", "panel"].map((part) =>
        document.querySelector(`#bottom [data-part=${part}]`)!,
      )
      let far = 0
      for (const end = performance.now() + ms; performance.now() < end;) {
        await new Promise((next) => requestAnimationFrame(() => setTimeout(next)))
        const [from, to] = [trigger!.getBoundingClientRect(), panel!.getBoundingClientRect()]
        far = Math.max(far, Math.abs(to.left - from.left), Math.abs(to.top - from.bottom - 8))
      }
      return far
    }, ms)

  test("a panel goes with a trigger that a transition or an animation takes along", async ({
    fromServer,
  }) => {
    const { page, wake } = await fromServer("popovers")
    await wake()
    await farthest(page, 100)
    await page.evaluate(() => {
      const place = document.getElementById("bottom")!
      place.style.transition = "transform 400ms linear"
      place.getBoundingClientRect()
      place.style.transform = "translateX(160px)"
    })
    // One frame of it is 7 px long.
    expect(await farthest(page, 700)).toBeLessThan(20)
    expect(await farthest(page, 50)).toBeLessThan(1)
    // Of one that a script starts, the browser tells only that the trigger has left its place.
    await page.evaluate(() => {
      const way = [{ transform: "translateX(160px)" }, { transform: "translateX(0)" }]
      document.getElementById("bottom")!.animate(way, { duration: 400, fill: "forwards" })
    })
    expect(await farthest(page, 700)).toBeLessThan(80)
    expect(await farthest(page, 50)).toBeLessThan(1)
  })

  test("the trigger is measured once per frame when two areas scroll and the page changes", async ({
    fromServer,
  }) => {
    const { page, wake } = await fromServer("popovers")
    await wake()
    // In the first frame, the browser tells of the size that each panel begins with, and that is one more look.
    await farthest(page, 100)
    const { reads, distances } = await page.evaluate(async () => {
      const area = document.body.appendChild(document.createElement("div"))
      area.style.cssText = "height: 80px; width: 80px; overflow: auto"
      area.innerHTML = "<div>text</div>".repeat(1000)
      document.body.style.height = "2000px"
      const trigger = document.querySelector("#bottom [data-part=trigger]")!
      const panel = document.querySelector("#bottom [data-part=panel]")!
      const bounds = trigger.getBoundingClientRect.bind(trigger)
      const counts = new Map<CSSNumberish | null, number>()
      trigger.getBoundingClientRect = () => {
        const frame = document.timeline.currentTime
        counts.set(frame, (counts.get(frame) ?? 0) + 1)
        return bounds()
      }
      const distances = []
      for (let step = 1; step <= 8; step++) {
        for (const child of area.children) child.setAttribute("title", String(step))
        area.scrollTop += 10
        window.scrollTo(0, 2 * step)
        await new Promise((next) => requestAnimationFrame(() => setTimeout(next)))
        distances.push(panel.getBoundingClientRect().top - bounds().bottom)
      }
      return { reads: [...counts.values()], distances }
    })
    expect(
      distances.every((one) => near(one, APART)),
      JSON.stringify(distances),
    ).toBe(true)
    expect(Math.max(...reads)).toBe(1)
  })

  test("a panel at rest asks for no frame, whatever fades or turns on the page", async ({ fromServer }) => {
    const { page, wake } = await fromServer("popovers")
    await wake()
    await page.evaluate(() => {
      const fades = [{ opacity: 1 }, { opacity: 0.5 }]
      document.getElementById("bottom")!.animate(fades, { duration: 400, iterations: Infinity })
      const other = document.createElement("div")
      other.style.cssText = "position: fixed; left: 0; top: 0; width: 20px; height: 20px"
      document.body.append(other)
      other.animate([{ rotate: "0deg" }, { rotate: "360deg" }], { duration: 400, iterations: Infinity })
    })
    await farthest(page, 300)
    const asked = await page.evaluate(async () => {
      const ask = window.requestAnimationFrame
      let asked = 0
      window.requestAnimationFrame = (frame) => {
        asked++
        return ask.call(window, frame)
      }
      await new Promise((next) => setTimeout(next, 500))
      return asked
    })
    expect(asked).toBe(0)
  })

  test("a page that refuses style attributes has its panels in place once the scripts run", async ({
    fromServer,
  }) => {
    const policy = `<meta http-equiv="Content-Security-Policy" content="style-src-attr 'none'" />`
    const places = SIDES.map(
      (side, at) => `#${side} { position: absolute; left: 400px; top: ${100 + at * 160}px }`,
    )
    const { page, wake } = await fromServer("popovers", {}, `${policy}<style>${places.join(" ")}</style>`)
    await wake()
    await farthest(page, 100)
    for (const side of SIDES) {
      const [panel, trigger] = [
        (await page.locator(`#${side} [data-part=panel]`).boundingBox())!,
        (await page.locator(`#${side} [data-part=trigger]`).boundingBox())!,
      ]
      const apart = {
        top: trigger.y - panel.y - panel.height,
        right: panel.x - trigger.x - trigger.width,
        bottom: panel.y - trigger.y - trigger.height,
        left: trigger.x - panel.x - panel.width,
      }[side]
      expect(near(apart, APART), `${side}: ${apart}`).toBe(true)
    }
  })
})

test.describe("the place of a panel", () => {
  const edgesOf = ({ left, top, right, bottom }: Box) => ({
    left,
    top,
    right: WINDOW.width - right,
    bottom: WINDOW.height - bottom,
  })

  test("is on the new side, and as high as it needs, when the side changes while it is open", async ({
    open,
  }) => {
    const given = { open: true, left: 250, top: 130, height: 1100 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      await expectInPlace(page, "bottom")
      for (const [side, height, wanted] of [
        ["left", 1100, 400 - 2 * APART],
        ["left", 40, 72],
        ["bottom", 1100, 400 - 170 - 2 * APART],
        ["right", 40, 72],
        ["right", 1100, 400 - 2 * APART],
        ["top", 40, 72],
      ] as const) {
        await set(page, { side, height })
        await settle(page)
        const { panel, side: found } = await placeOf(page)
        const name = `${side} ${height}`
        expect(found, name).toBe(side)
        expect(near(panel.height, wanted), `${name}: ${panel.height}`).toBe(true)
      }
    })
  })

  test("counts in the lengths of a page that is zoomed, or of a piece of it", async ({ open }) => {
    for (const hasNoWord of [false, true])
      for (const selector of ["html", ".place"])
        for (const zoom of [1.25, 0.8]) {
          const given = { open: true, left: 180, top: 80, height: 60 }
          await open("a-popover", { window: WINDOW, with: given }, async (page) => {
            const name = `${selector} ${zoom}`
            await page.evaluate(
              ([selector, zoom, hasNoWord]) => {
                // Browsers of January 2026 do not all tell the zoom of an element.
                if (hasNoWord) delete (Element.prototype as { currentCSSZoom?: number }).currentCSSZoom
                document.querySelector<HTMLElement>(selector)!.style.setProperty("zoom", String(zoom))
              },
              [selector, zoom, hasNoWord] as const,
            )
            await draw(page)
            const { side, distance, panel, trigger } = await placeOf(page)
            expect(side, name).toBe("bottom")
            expect(near(distance, APART * zoom), `${name}: ${distance}`).toBe(true)
            expect(near(panel.left, trigger.left), `${name}: ${panel.left}`).toBe(true)
            // It scrolls in the room that is left, and keeps to the window.
            await set(page, { height: 900 })
            await draw(page)
            const { panel: high } = await placeOf(page)
            expect(near(WINDOW.height - high.bottom, APART * zoom), `${name}: ${high.bottom}`).toBe(true)
            await set(page, { side: "right" })
            await draw(page)
            const edges = edgesOf((await placeOf(page)).panel)
            expect(near(edges.top, APART * zoom), `${name}: ${edges.top}`).toBe(true)
            expect(near(edges.bottom, APART * zoom), `${name}: ${edges.bottom}`).toBe(true)
          })
        }
  })

  test("keeps the one length to its trigger and the other one to the window, on whichever side", async ({
    open,
  }) => {
    const [offset, edge] = [20, 32]
    for (const [asked, at, side] of [
      ["bottom", { top: 120 }, "bottom"],
      ["bottom", { top: 260 }, "top"],
      ["top", { top: 260 }, "top"],
      ["top", { top: 120 }, "bottom"],
      ["right", { left: 60 }, "right"],
      ["right", { left: 400 }, "left"],
      ["left", { left: 400 }, "left"],
      ["left", { left: 60 }, "right"],
    ] as const) {
      const given = { open: true, side: asked, left: 250, ...at, height: 900, width: 240 }
      await open("a-popover", { window: WINDOW, with: given }, async (page) => {
        const name = `${asked} ${JSON.stringify(at)}`
        await page.evaluate(
          ([offset, edge]) => {
            const [around, panel] = [".pm-popover", ".pm-popover-panel"].map((name) =>
              document.querySelector<HTMLElement>(name)!,
            )
            around!.style.setProperty("--pm-panel-edge", `${edge}px`)
            panel!.style.setProperty("--pm-panel-offset", `${offset}px`)
          },
          [offset, edge] as const,
        )
        await set(page, { height: 901 })
        await settle(page)
        const { side: found, distance, panel } = await placeOf(page)
        expect(found, name).toBe(side)
        expect(near(distance, offset), `${name}: ${distance} to the trigger`).toBe(true)
        const edges = edgesOf(panel)
        for (const one of side === "top" || side === "bottom" ? [side] : (["top", "bottom"] as const))
          expect(near(edges[one], edge), `${name}: ${edges[one]} to the ${one}`).toBe(true)
      })
    }
    // 205 are left beside the trigger. Both lengths count when it is asked whether that holds the panel.
    for (const [width, side] of [
      [205 - 32 - offset - edge, "right"],
      [205 - 32 - offset - edge + 2, "left"],
    ] as const)
      await open("a-popover", { window: WINDOW, with: { side: "right", left: 300, width } }, async (page) => {
        const lengths = `.pm-popover { --pm-panel-edge: ${edge}px !important }
          .pm-popover-panel { --pm-panel-offset: ${offset}px !important }`
        await page.addStyleTag({ content: lengths })
        await set(page, { open: true })
        await settle(page)
        const { side: found, distance } = await placeOf(page)
        expect([found, near(distance, offset)], `${width}: ${distance}`).toEqual([side, true])
      })
  })

  test("is beside a trigger that is ever so far away", async ({ open }) => {
    for (const side of ["bottom", "right"] as const) {
      const given = { open: true, side, left: 200, top: 1_350_000, page: 1_370_000 }
      await open("a-popover", { window: WINDOW, with: given }, async (page) => {
        const { distance, panel, trigger } = await placeOf(page)
        expect(near(distance, APART), `${side}: ${distance}`).toBe(true)
        expect(panel.bottom).toBeGreaterThan(trigger.top - APART - 1)
        await page.evaluate(() => scrollTo(0, 1_349_800))
        await draw(page)
        // It may stay on the side to which it had to go.
        await expectInPlace(page, (await placeOf(page)).side as Side)
      })
    }
  })

  test("is the other side for as long as that has room, also when the first one has it again", async ({
    open,
  }) => {
    const given = { open: true, left: 180, top: 300, page: 3000 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      const sideAt = async (y: number) => {
        await page.evaluate((y) => scrollTo(0, y), y)
        await draw(page)
        return (await placeOf(page)).side
      }
      expect(await sideAt(0)).toBe("top")
      // 150 above the trigger and 210 below it, where 108 are enough.
      expect(await sideAt(150)).toBe("top")
      expect(await sideAt(280)).toBe("bottom")
      expect(await sideAt(150)).toBe("bottom")
      expect(await sideAt(0)).toBe("top")
    })
  })
})

test.describe("the focus and the keys in a panel", () => {
  const openByKey = async (page: Page) => {
    await page.locator("[data-part=control]").focus()
    await key(page, "Enter")
    await settle(page)
  }
  const withAField = (what: string) => ({ window: WINDOW, with: { what } })
  const scrolled = (page: Page) =>
    page.evaluate(() => [Math.round(stage.partCalled("panel")!.scrollTop), Math.round(scrollY)])

  test("what gets the focus from a control that is disabled can be seen, and the page does not scroll", async ({
    open,
  }) => {
    await open("popover-with-a-field", withAField("far apart"), async (page) => {
      await page.evaluate(() => scrollTo(0, 20))
      await draw(page)
      await openByKey(page)
      expect(await focusedPart(page)).toBe("first")
      await set(page, { disabled: true })
      await settle(page)
      expect(await focusedPart(page)).toBe("second")
      const [panel, second] = [await boxOf(page, "panel"), await boxOf(page, "second")]
      expect(second.top).toBeGreaterThanOrEqual(panel.top)
      expect(second.bottom).toBeLessThanOrEqual(panel.bottom)
      expect((await scrolled(page))[1]).toBe(20)
    })
  })

  test("goes first to what Tab would go to: a text that can be edited, or the chosen radio", async ({
    open,
  }) => {
    for (const what of ["editable", "not to be edited", "radios"])
      await open("popover-with-a-field", withAField(what), async (page) => {
        await openByKey(page)
        expect(await focusedPart(page), what).toBe("first")
        if (what !== "editable") return
        await page.keyboard.type("Oh, ")
        const text = await page.evaluate(() => stage.partCalled("first")!.textContent)
        expect(text).toContain("Oh, ")
      })
  })

  for (const what of ["Input", "Textarea", "input", "textarea"] as const)
    test(`a word in work in a text field takes Escape for itself, and so does the application: ${what}`, async ({
      open,
    }) => {
      await open("popover-with-a-field", withAField(what), async (page) => {
        await openByKey(page)
        expect(await focusedPart(page)).toBe("first")
        // Safari ends the word before it tells of the key, which then has the number of a key of an input method.
        for (const composing of [{ isComposing: true }, { keyCode: 229 }])
          expect(
            await page.evaluate((composing) => {
              const init = { key: "Escape", bubbles: true, cancelable: true, composed: true, ...composing }
              return stage.partCalled("first")!.dispatchEvent(new KeyboardEvent("keydown", init))
            }, composing),
          ).toBe(true)
        await settle(page)
        expect(await events(page)).toEqual([["onPress", true]])

        await page.evaluate(() => {
          const prevent = (event: Event) => event.preventDefault()
          stage.partCalled("first")!.addEventListener("keydown", prevent, { once: true })
        })
        await key(page, "Escape")
        expect(await events(page)).toEqual([["onPress", true]])
        expect(await focusedPart(page)).toBe("first")
        await key(page, "Escape")
        await settle(page)
        expect(await events(page)).toEqual([
          ["onPress", true],
          ["onPress", false],
        ])
        expect(await focusedPart(page)).toBe("control")
      })
    })

  for (const what of ["Input", "Textarea", "input", "textarea"] as const)
    test(`the arrows, Home and End stay in a text field: ${what}`, async ({ open }) => {
      await open("popover-with-a-field", withAField(what), async (page) => {
        await openByKey(page)
        const caret = () =>
          page.evaluate(
            () => (stage.partCalled("first") as HTMLInputElement | HTMLTextAreaElement).selectionStart,
          )
        await page.evaluate(() => (stage.partCalled("first") as HTMLInputElement).setSelectionRange(3, 3))
        for (const [name, wanted] of [
          ["ArrowRight", 4],
          ["ArrowLeft", 3],
          ["End", 6],
          ["Home", 0],
        ] as const) {
          await key(page, name)
          await draw(page)
          expect(await caret(), name).toBe(wanted)
          expect(await scrolled(page), name).toEqual([0, 0])
        }
        for (const name of ["ArrowDown", "ArrowUp"]) {
          await key(page, name)
          await draw(page)
          expect(await scrolled(page), name).toEqual([0, 0])
          expect(await focusedPart(page), name).toBe("first")
        }
      })
    })

  test("a panel that has the focus itself scrolls with the keys, and the page does not", async ({ open }) => {
    const given = { inside: "text", height: 1200, page: 3000 }
    await open("a-popover", { window: WINDOW, with: given }, async (page) => {
      await openByKey(page)
      expect(await focusedPart(page)).toBe("panel")
      for (const [name, isOn] of [
        ["ArrowDown", true],
        ["PageDown", true],
        ["End", true],
        ["ArrowUp", false],
        ["PageUp", false],
        ["Home", false],
      ] as const) {
        const [before = 0] = await scrolled(page)
        await page.keyboard.press(name)
        // The browser scrolls smoothly, in its own time.
        await expect
          .poll(async () => Math.sign((await scrolled(page))[0]! - before), { message: name })
          .toBe(isOn ? 1 : -1)
        let last = NaN
        await expect
          .poll(async () => last === (last = (await scrolled(page))[0]!), { message: `${name} rests` })
          .toBe(true)
      }
      expect((await scrolled(page))[1]).toBe(0)
      expect(await focusedPart(page)).toBe("panel")
    })
  })

  test("Escape leaves it to nobody when the trigger was disabled meanwhile", async ({ open }) => {
    await open("a-popover", { window: WINDOW, with: {} }, async (page) => {
      await openByKey(page)
      await set(page, { disabled: true })
      await key(page, "Escape")
      await settle(page)
      expect(await isThere(page)).toBe(false)
      expect(await focusedPart(page)).toBe("BODY")
      expect(await events(page)).toEqual([
        ["onPress", true],
        ["onPress", false],
      ])
    })
  })

  test("a composition in a text field of the kit ends with its Escape, and the panel with the next one", async ({
    open,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "only Chromium lets a test compose a text")
    for (const what of ["Input", "Textarea"])
      await open("popover-with-a-field", withAField(what), async (page) => {
        await openByKey(page)
        const session = await page.context().newCDPSession(page)
        const compose = (text: string) =>
          session.send("Input.imeSetComposition", { text, selectionStart: 1, selectionEnd: 1 })
        const text = () => page.evaluate(() => (stage.partCalled("first") as HTMLInputElement).value)
        await compose("か")
        await draw(page)
        expect(await text()).toContain("か")
        await session.send("Input.dispatchKeyEvent", {
          type: "rawKeyDown",
          key: "Escape",
          code: "Escape",
          windowsVirtualKeyCode: 229,
        })
        await settle(page)
        expect(await isThere(page), what).toBe(true)
        await compose("")
        await settle(page)
        expect(await events(page), what).toEqual([["onPress", true]])
        await key(page, "Escape")
        await settle(page)
        expect(await events(page), what).toEqual([
          ["onPress", true],
          ["onPress", false],
        ])
      })
  })

  test("a press in a text field of the kit gives it the focus and closes nothing", async ({ open }) => {
    for (const what of ["Input", "Textarea"])
      await open("popover-with-a-field", withAField(what), async (page) => {
        await press(page, "control")
        await settle(page)
        // Beside its text, where only the frame of the field is.
        const { left, top, height } = await boxOf(page, "first")
        await page.mouse.click(left + 3, top + height / 2)
        await settle(page)
        await page.keyboard.type("x")
        await settle(page)
        expect(await focusedPart(page), what).toBe("first")
        const text = await page.evaluate(() => (stage.partCalled("first") as HTMLInputElement).value)
        expect(text, what).toContain("x")
        expect(await events(page), what).toEqual([["onPress", true]])
        await page.mouse.click(590, 390)
        await settle(page)
        expect((await events(page)).slice(1), what).toEqual([["onPress", false]])
      })
  })

  test("a text field in a panel is no part of the Input Group around the trigger", async ({ open }) => {
    await open("popover-in-a-group", { window: WINDOW }, async (page) => {
      const ofTheGroup = () => page.evaluate(() => stage.partCalled("reset")!.textContent)
      const frameOf = (part: string) =>
        page.evaluate((part) => {
          const field = stage.partCalled(part)!
          return [field.classList.contains("pm-input-control"), field.getAttribute("aria-describedby")]
        }, part)
      expect(await ofTheGroup()).toBe("false false")
      expect(await frameOf("label")).toEqual([false, "in-front"])
      await openByKey(page)
      expect(await focusedPart(page)).toBe("first")
      // Its error, its focus and its frame are its own, and the text of the group is not read out with it.
      expect(await frameOf("first")).toEqual([true, null])
      expect(await ofTheGroup()).toBe("false false")
      await key(page, "Escape")
      await settle(page)
      await page.locator("input[data-part=label]").focus()
      await draw(page)
      expect(await ofTheGroup()).toBe("true false")
    })
  })
})
