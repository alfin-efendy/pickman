// A press in an Input Group or on the label of a Field that is held while the application changes the page. Each table
// has one row for each change, and tries it with each way to press. It runs in three browsers; only Chromium lets a
// test hold a finger down.

import type { Page } from "@playwright/test"

import { draw, events, expect, finger, FINGER, set, test } from "./controls/controls"
import type { Stage } from "./runner/page"

declare const stage: Stage

const ROW = "a-held-row"
const BUTTON = "[data-buttons] button"
const LABEL = ".pm-field-label"
const TEXT = '[data-part="startText"]'

type Options = Record<string, unknown>
const POINTERS = ["mouse", "finger"] as const
const WAYS = [...POINTERS, "Space", "Enter"] as const
type Way = (typeof WAYS)[number]

const NO_FINGER = "Only Chromium lets a test hold a finger down."

const middle = async (page: Page, selector: string) => {
  const { x, y, width, height } = (await page.locator(selector).first().boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}
const clickOn = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((it: HTMLElement) => it.click())

/** What the application has heard: the Button that was pressed, the Switch that has changed, the focus of the Input. */
const told = async (page: Page) => (await events(page)).map(([, what]) => what)

/** Holds something in one of the ways. A key that is held comes again and again, also when the focus has returned. */
async function hold(page: Page, way: Way, selector: string) {
  if (way === "Space" || way === "Enter") {
    const down = async () => {
      await page.locator(selector).first().focus()
      await page.keyboard.down(way)
    }
    await down()
    return { again: down, up: () => page.keyboard.up(way) }
  }
  const at = await middle(page, selector)
  const again = async () => {}
  if (way === "finger") {
    const touch = await finger(page)
    await touch.down(at)
    return { again, up: touch.up }
  }
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  return { again, up: () => page.mouse.up() }
}

/** Waits until so much was told, since a browser sends the click of a finger a moment later. The other rows go on. */
async function expectTold(page: Page, many: number, what: string) {
  const count = async () => (await told(page)).length
  await expect
    .poll(count, { timeout: 2000 })
    .toBe(many)
    .catch(() => {})
  expect.soft(await count(), what).toBe(many)
}

/** Each step is what the application sets, one after another while the thing is held. */
type Change = { start?: Options; steps: Options[]; counts?: boolean }

const AWAY = { group: { style: "transform: translateY(200px)" } }
const BACK = { group: {} }
const MOVES: { [name: string]: Change } = {
  "gone from under the pointer": { steps: [AWAY] },
  "gone from under the pointer, and back": { steps: [AWAY, BACK] },
}

const button = (options: Options) => ({ button: options })
const OF_A_BUTTON: { [name: string]: Change } = {
  "nothing happens": { steps: [{}], counts: true },
  "another label": { steps: [button({ label: "Wipe" })] },
  "another label, and the first one again": {
    steps: [button({ label: "Wipe" }), button({ label: "Save" })],
  },
  "another label under the same id": {
    start: button({ id: "it" }),
    steps: [button({ id: "it", label: "Save (9)" }), button({ id: "it", label: "Save (8)" })],
    counts: true,
  },
  "another id under the same label": { start: button({ id: "blue" }), steps: [button({ id: "red" })] },
  "another id, and the first one again": {
    start: button({ id: "blue" }),
    steps: [button({ id: "red" }), button({ id: "blue" })],
  },
  "another name from elements with the same text": {
    start: button({ "aria-labelledby": "save-name" }),
    steps: [button({ "aria-labelledby": "wipe-name" })],
  },
  "disabled with the Input, and enabled": { steps: [{ own: { disabled: true } }, { own: {} }] },
  "disabled by itself, and enabled": { steps: [button({ disabled: true }), button({})] },
  "a new Button in its place": { steps: [{ buttons: 2, ...button({ label: "Wipe" }) }] },
  "a new Field in its place": { steps: [{ row: 2, ...button({ label: "Wipe" }) }] },
}

test.describe("a Button of an Input Group", () => {
  for (const way of WAYS)
    test(`that ${way} holds belongs to its control`, async ({ open, browserName }) => {
      test.skip(way === "finger" && browserName !== "chromium", NO_FINGER)
      const isPointer = way === "mouse" || way === "finger"
      const user = way === "finger" ? FINGER : {}
      const changes = { ...OF_A_BUTTON, ...(isPointer && MOVES) }
      for (const [name, { start = {}, steps, counts = false }] of Object.entries(changes))
        await open(ROW, { with: start, user }, async (page) => {
          const held = await hold(page, way, BUTTON)
          // Enter presses as it goes down, and here it is asked only whether it does so again.
          const before = way === "Enter" ? 1 : 0
          for (const step of steps) await set(page, step)
          await held.again()
          await held.up()
          if (counts) return expectTold(page, before + 1, name)
          await draw(page)
          const now = (await told(page)).length
          expect.soft(now, name).toBe(before)
          // The next press is one of its own.
          await set(page, BACK)
          const next = await hold(page, way, BUTTON)
          await next.up()
          await expectTold(page, now + 1, `${name}, the next press`)
        })
    })

  test("an application that changes the action on the key itself cannot press the new one", async ({
    open,
  }) => {
    for (const key of ["Space", "Enter"])
      await open(ROW, {}, async (page) => {
        await page.locator(BUTTON).focus()
        await page.locator(BUTTON).evaluate(
          (it, type) => {
            it.addEventListener(type, () => void stage.set({ button: { label: "Wipe" } }), { once: true })
          },
          key === "Space" ? "keyup" : "keydown",
        )
        await page.keyboard.press(key)
        await draw(page)
        expect.soft(await told(page), key).toEqual([])
        await page.keyboard.press(key)
        expect.soft(await told(page), `${key}, the next press`).toEqual(["Wipe"])
      })
  })

  test("a hidden alternative in its name does not count until it is shown", async ({ open }) => {
    for (const hidden of ['aria-hidden="true"', "hidden", 'style="display:none"']) {
      const named = (label: string) => button({ label, "aria-labelledby": "save-name" })
      await open(ROW, { with: named("Save") }, async (page) => {
        const reference = page.locator("#save-name")
        await reference.evaluate((it, hidden) => {
          it.removeAttribute("aria-label")
          it.innerHTML = `<span>Save</span><span ${hidden}>Wipe</span>`
        }, hidden)
        await expect(page.locator(BUTTON)).toHaveAccessibleName("Save")
        const held = await hold(page, "mouse", BUTTON)
        await reference.evaluate((it, hidden) => {
          it.innerHTML = `<span ${hidden}>Save</span><span>Wipe</span>`
        }, hidden)
        await set(page, named("Wipe"))
        await expect(page.locator(BUTTON)).toHaveAccessibleName("Wipe")
        await held.up()
        expect.soft(await told(page), hidden).toEqual([])
      })
    }
  })

  for (const way of POINTERS)
    test(`that comes under the ${way} as another one is let go is not pressed`, async ({
      open,
      browserName,
    }) => {
      test.skip(way === "finger" && browserName !== "chromium", NO_FINGER)
      const user = way === "finger" ? FINGER : {}
      const places = {
        "in the same element": {},
        "in another element": { buttons: 2 },
        "in another Field": { row: 2 },
      }
      for (const [name, place] of Object.entries(places))
        for (const type of ["pointerup", "touchend", "mousedown", "mouseup"])
          await open(ROW, { user }, async (page) => {
            const held = await hold(page, way, BUTTON)
            await page.evaluate(
              ([type, options]) =>
                document.addEventListener(type, () => void stage.set(options), { once: true }),
              [type, { ...place, ...button({ label: "Wipe" }) }] as const,
            )
            await held.up()
            await draw(page)
            await draw(page)
            expect.soft(await told(page), `${name}, at ${type}`).not.toContain("Wipe")
          })
    })
})

test.describe("a press that no pointer makes", () => {
  test("counts on a Button and on a text of the group, whatever was pressed before", async ({ open }) => {
    await open(ROW, { with: button({ id: "it" }) }, async (page) => {
      const other = await middle(page, '[data-part="other"]')
      const outside = await middle(page, '[data-part="outside"]')
      /** As some screen readers have it: the events of a mouse, for which no pointer goes down. */
      const asAMouse = () =>
        page.locator(BUTTON).evaluate((it) => {
          const { left, top } = it.getBoundingClientRect()
          const at = { bubbles: true, cancelable: true, detail: 1, clientX: left + 9, clientY: top + 9 }
          for (const type of ["mousedown", "mouseup", "click"]) it.dispatchEvent(new MouseEvent(type, at))
        })
      const ways = {
        "a script": () => clickOn(page, BUTTON),
        // The browser makes a second click out of the one on the label.
        "a label of HTML": () => page.mouse.click(outside.x, outside.y),
        "the events of a mouse": asAMouse,
        "the same behind a disabled Button, where no click followed the lift": async () => {
          await set(page, button({ id: "it", disabled: true }))
          const at = await middle(page, BUTTON)
          await page.mouse.click(at.x, at.y)
          await set(page, button({ id: "it" }))
          await asAMouse()
        },
        "the same behind the other button of the mouse": async () => {
          await page.mouse.click(other.x, other.y, { button: "right" })
          await asAMouse()
        },
      }
      for (const [name, press] of Object.entries(ways)) {
        const before = (await told(page)).length
        await page.mouse.click(other.x, other.y)
        await press()
        await draw(page)
        expect.soft((await told(page)).length, name).toBe(before + 1)
      }
      await page.mouse.click(other.x, other.y)
      await clickOn(page, TEXT)
      expect.soft((await told(page)).at(-1), "a text").toBe("focus")
    })
  })

  test("counts while a pointer still holds what was called off", async ({ open }) => {
    await open(ROW, {}, async (page) => {
      const held = await hold(page, "mouse", BUTTON)
      await set(page, button({ label: "Wipe" }))
      await clickOn(page, BUTTON)
      expect(await told(page)).toEqual(["Wipe"])
      await held.up()
      await draw(page)
      expect(await told(page)).toEqual(["Wipe"])
    })
  })
})

test.describe("the label of a Field", () => {
  const CHANGES: { [name: string]: Change } = {
    "nothing happens": { steps: [{}], counts: true },
    "its control is disabled, and enabled": { steps: [{ own: { disabled: true } }, { own: {} }] },
    "its control was disabled, and is enabled": { start: { own: { disabled: true } }, steps: [{ own: {} }] },
    "another label": { steps: [{ label: "Edit red" }] },
    "another label over a control with the same id": {
      start: { own: { id: "it" } },
      steps: [{ label: "Edit blue, 9 left" }],
      counts: true,
    },
    "a control with another id": { start: { own: { id: "blue" } }, steps: [{ own: { id: "red" } }] },
    "a new Field in its place": { steps: [{ row: 2, label: "Edit red" }] },
  }
  for (const control of ["switch", "group"] as const)
    for (const way of POINTERS)
      test(`that the ${way} holds belongs to its ${control}`, async ({ open, browserName }) => {
        test.skip(way === "finger" && browserName !== "chromium", NO_FINGER)
        const user = way === "finger" ? FINGER : {}
        for (const [name, { start = {}, steps, counts = false }] of Object.entries(CHANGES))
          await open(ROW, { with: { control, ...start }, user }, async (page) => {
            const held = await hold(page, way, LABEL)
            for (const step of steps) await set(page, step)
            await held.up()
            await draw(page)
            await expectTold(page, counts ? 1 : 0, name)
          })
      })

  test("does nothing when another control has come into its Field", async ({ open }) => {
    await open(ROW, {}, async (page) => {
      const held = await hold(page, "mouse", LABEL)
      await set(page, { control: "switch" })
      await held.up()
      await draw(page)
      expect(await told(page)).toEqual([])
    })
  })

  test("does nothing when a finger is lifted over a new Field", async ({ open, browserName }) => {
    test.skip(browserName !== "chromium", NO_FINGER)
    for (const type of ["pointerup", "touchend"])
      await open(ROW, { with: { control: "switch" }, user: FINGER }, async (page) => {
        const held = await hold(page, "finger", LABEL)
        await page.evaluate((type) => {
          const change = () => void stage.set({ row: 2, label: "Edit red" })
          document.addEventListener(type, change, { once: true })
        }, type)
        await held.up()
        await draw(page)
        await draw(page)
        expect.soft(await told(page), type).toEqual([])
      })
  })
})

test.describe("a Label that stands alone", () => {
  const CHANGES: { [name: string]: Change } = {
    "nothing happens": { steps: [{}], counts: true },
    "its control is disabled, and enabled": { steps: [{ own: { disabled: true } }, { own: {} }] },
    "its control was disabled, and is enabled": { start: { own: { disabled: true } }, steps: [{ own: {} }] },
    "it is disabled itself, and enabled": { steps: [{ isOff: true }, { isOff: false }] },
    "another control with the same id": { start: { kind: "checkbox" }, steps: [{ kind: "switch" }] },
    "another name of the control": { steps: [{ own: { label: "Another one" } }], counts: true },
  }
  for (const way of POINTERS)
    test(`that the ${way} holds belongs to its control`, async ({ open, browserName }) => {
      test.skip(way === "finger" && browserName !== "chromium", NO_FINGER)
      const user = way === "finger" ? FINGER : {}
      for (const [name, { start = {}, steps, counts = false }] of Object.entries(CHANGES))
        await open("labels", { with: start, user }, async (page) => {
          const held = await hold(page, way, '[data-part="other"]')
          for (const step of steps) await set(page, step)
          await held.up()
          await draw(page)
          await expectTold(page, counts ? 1 : 0, name)
          const now = (await told(page)).length
          await (await hold(page, way, '[data-part="other"]')).up()
          await expectTold(page, now + 1, `${name}, the next press`)
        })
    })

  test("leads to its control when a script presses it, right behind a press elsewhere", async ({ open }) => {
    await open("labels", {}, async (page) => {
      await page.mouse.click(600, 600)
      await clickOn(page, '[data-part="other"]')
      expect(await told(page)).toHaveLength(1)
    })
  })
})

test("a fieldset disabled for one turn cancels the press through a label or a group text", async ({
  open,
}) => {
  const trials = [
    { pageName: "labels", control: "switch", at: ".pm-label", wrap: "#it" },
    { pageName: ROW, control: "switch", at: LABEL, wrap: ".pm-field" },
    { pageName: ROW, control: "group", at: TEXT, wrap: ".pm-field" },
  ]
  for (const { pageName, control, at, wrap } of trials)
    for (const legend of [true, false])
      await open(pageName, { with: { control } }, async (page) => {
        await page.locator(wrap).evaluate((it, legend) => {
          const fieldset = document.createElement("fieldset")
          it.before(fieldset)
          const place = legend ? fieldset.appendChild(document.createElement("legend")) : fieldset
          place.append(it)
        }, legend)
        const held = await hold(page, "mouse", at)
        await page.locator("fieldset").evaluate((it: HTMLFieldSetElement) => {
          it.disabled = true
          it.disabled = false
        })
        await draw(page)
        await held.up()
        expect.soft(await told(page), `${at}, legend: ${legend}`).toHaveLength(legend ? 1 : 0)
      })
})

test("a press on the text of a group belongs to its Input", async ({ open }) => {
  const changes: { [name: string]: Change } = {
    "nothing happens": { steps: [{}], counts: true },
    "another text": { steps: [{ group: { start: "EUR" } }], counts: true },
    "a new Input": { steps: [{ input: 2 }] },
    "disabled, and enabled": { steps: [{ own: { disabled: true } }, { own: {} }] },
    ...MOVES,
  }
  for (const [name, { steps, counts = false }] of Object.entries(changes))
    await open(ROW, {}, async (page) => {
      const held = await hold(page, "mouse", TEXT)
      for (const step of steps) await set(page, step)
      await held.up()
      await draw(page)
      expect.soft(await told(page), name).toEqual(counts ? ["focus"] : [])
    })
})

test.describe("a press whose Button stands under the pointer again at the end", () => {
  /** Holds it, takes the pointer elsewhere if asked, lets the page change, and ends at the same point. */
  async function roundTrip(page: Page, leaves: boolean, change: () => Promise<void>) {
    const at = await middle(page, BUTTON)
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    if (leaves) await page.mouse.move(at.x + 300, at.y + 200)
    await draw(page)
    await change()
    await page.mouse.move(at.x, at.y)
    await page.mouse.up()
    await draw(page)
  }
  /** A browser tells that something has scrolled only as it draws. */
  const scroll = (page: Page, to: number) =>
    page.evaluate(
      (to) =>
        new Promise<void>((done) => {
          document.addEventListener("scroll", () => done(), { once: true })
          scrollTo(0, to)
        }),
      to,
    )

  test("an animation may move a Button a little, but not away and back", async ({ open }) => {
    await open(ROW, {}, async (page) => {
      for (const distance of [3, 200]) {
        await roundTrip(page, true, async () => {
          // A movement of the browser changes nothing in the tree and scrolls nothing.
          await page.locator(BUTTON).evaluate(async (button, distance) => {
            const group = button.closest(".pm-input-group")!
            const move = group.animate({ transform: ["none", `translateY(${distance}px)`] }, 1000)
            move.pause()
            move.currentTime = 900
            await stage.draw()
            await stage.draw()
            move.cancel()
            await stage.draw()
          }, distance)
        })
        expect(await told(page), `${distance}px`).toEqual(["Save"])
      }
    })
  })

  for (const leaves of [true, false])
    test(`counts only when it has stood still, while the pointer ${leaves ? "was elsewhere" : "stayed"}`, async ({
      open,
    }) => {
      await open(ROW, {}, async (page) => {
        await roundTrip(page, leaves, async () => {})
        expect(await told(page)).toEqual(["Save"])
        await roundTrip(page, leaves, async () => {
          await set(page, AWAY)
          await set(page, BACK)
        })
        expect.soft(await told(page), "moved").toEqual(["Save"])
        await page.evaluate(() => {
          const long = '<i style="position: absolute; top: 0; width: 1px; height: 3000px"></i>'
          document.body.insertAdjacentHTML("beforeend", long)
        })
        await roundTrip(page, leaves, async () => {})
        const before = await told(page)
        expect(before).toEqual(["Save", "Save"])
        await roundTrip(page, leaves, async () => {
          for (const y of [300, 0]) {
            await scroll(page, y)
            await draw(page)
          }
        })
        expect.soft(await told(page), "scrolled").toEqual(before)
      })
    })
})

/** How often the kit asks what stands at a point while the page changes 20 times. */
const looks = (page: Page) =>
  page.evaluate(async () => {
    let count = 0
    document.elementFromPoint = (x, y) => {
      count++
      return Document.prototype.elementFromPoint.call(document, x, y)
    }
    const other = document.querySelector('[data-part="other"]')!
    for (let turn = 0; turn < 20; turn++) {
      other.textContent = String(turn)
      await stage.draw()
    }
    delete (document as { elementFromPoint?: unknown }).elementFromPoint
    return count
  })

test("nothing is watched once a press has ended, whatever became of it", async ({ open }) => {
  await open(ROW, {}, async (page) => {
    const at = await middle(page, BUTTON)
    expect(await looks(page)).toBe(0)
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    // While it is held, somebody does look. Else the numbers below would say nothing.
    expect(await looks(page)).toBeGreaterThan(0)
    await page.mouse.up()
    expect.soft(await looks(page), "a press").toBe(0)
    await page.mouse.click(at.x, at.y, { button: "right" })
    expect.soft(await looks(page), "the other button of the mouse").toBe(0)
    await page.mouse.down()
    await page.mouse.move(at.x + 300, at.y + 200)
    await page.mouse.up()
    expect.soft(await looks(page), "a press that ends elsewhere").toBe(0)
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
    await page.mouse.move(-10, -10)
    await page.mouse.up()
    await page.mouse.move(at.x, at.y)
    expect.soft(await looks(page), "a lift outside the window").toBe(0)
    await page.mouse.down()
    await page.evaluate(() => window.dispatchEvent(new FocusEvent("blur")))
    expect.soft(await looks(page), "a user who has gone to another window").toBe(0)
    await page.mouse.up()
    await page.locator(BUTTON).focus()
    await page.keyboard.press("Space")
    expect.soft(await looks(page), "a key").toBe(0)
  })
})

test("the last group leaves no listeners behind after a lift without a click", async ({ open }) => {
  await open("fields-in-a-list", { with: { kind: "group" } }, async (page) => {
    // Playwright installs its own pointer listeners on the first use of a locator.
    await page.locator("body").boundingBox()
    await page.evaluate(() => {
      const listeners = new Set<unknown>()
      const { addEventListener, removeEventListener } = EventTarget.prototype
      EventTarget.prototype.addEventListener = function (name, listener, options) {
        if (this === window && name === "pointerup") listeners.add(listener)
        addEventListener.call(this, name, listener, options)
      }
      EventTarget.prototype.removeEventListener = function (name, listener, options) {
        if (this === window && name === "pointerup") listeners.delete(listener)
        removeEventListener.call(this, name, listener, options)
      }
      Object.assign(window, { listeners })
    })
    const count = () => page.evaluate(() => (window as never as { listeners: Set<unknown> }).listeners.size)
    await set(page, { rows: [{ id: "blue", label: "Blue", disabled: true }] })
    const at = await middle(page, BUTTON)
    await page.mouse.click(at.x, at.y)
    expect(await count()).toBeGreaterThan(0)
    await set(page, { rows: [] })
    expect(await count()).toBe(0)
  })
})

test("a finger at the edge of a Button counts as the browser has it, and not when it ends beside", async ({
  open,
  browserName,
}) => {
  test.skip(browserName !== "chromium", NO_FINGER)
  await open(ROW, { user: FINGER }, async (page) => {
    const { x, y, height } = (await page.locator(BUTTON).boundingBox())!
    const session = await page.context().newCDPSession(page)
    const send = async (type: "touchStart" | "touchMove" | "touchEnd", left?: number) => {
      const at = { y: y + height / 2, radiusX: 20, radiusY: 20 }
      const touchPoints = left === undefined ? [] : [{ x: left, ...at }]
      await session.send("Input.dispatchTouchEvent", { type, touchPoints })
      await draw(page)
    }
    // A few px are no scroll, so the browser sends the click there still.
    await send("touchStart", x + 1)
    await send("touchMove", x - 4)
    await send("touchEnd")
    await draw(page)
    expect.soft(await told(page), "ends beside it").toEqual([])
    // A thumb is wide, and the browser takes one that is only a little beside something for one on that.
    const before = (await told(page)).length
    await send("touchStart", x - 2)
    await send("touchEnd")
    await expectTold(page, before + 1, "begins beside it")
  })
})

test("nothing is watched for a finger whose click the application has prevented", async ({
  open,
  browserName,
}) => {
  test.skip(browserName !== "chromium", NO_FINGER)
  await open(ROW, { user: FINGER }, async (page) => {
    await page.evaluate(() => {
      document.addEventListener("touchend", (event) => event.preventDefault(), { passive: false })
      const watching = new Set<MutationObserver>()
      const { observe, disconnect } = MutationObserver.prototype
      MutationObserver.prototype.observe = function (target, what) {
        // Only who holds something wants to hear of each letter of the page.
        if (target === document && what?.characterData) watching.add(this)
        observe.call(this, target, what)
      }
      MutationObserver.prototype.disconnect = function () {
        watching.delete(this)
        disconnect.call(this)
      }
      Object.assign(window, { watching })
    })
    const watching = () => page.evaluate(() => (window as never as { watching: Set<unknown> }).watching.size)
    const held = await hold(page, "finger", BUTTON)
    expect(await watching()).toBe(1)
    await held.up()
    expect(await watching()).toBe(0)
    expect(await told(page)).toEqual([])
  })
})
