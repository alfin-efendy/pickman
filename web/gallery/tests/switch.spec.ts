// What a case of Switch cannot say: how its thumb moves, what it does in a form and what a Field around
// it changes. What it shares with every control stands in controls.spec.ts.

import type { Page } from "@playwright/test"

import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  finger,
  FINGER,
  middleOf,
  mouseTo,
  optionsNow,
  set,
  settle,
  statesOf,
  styleOf,
  test,
  wait,
} from "./controls/controls"

const label = "Reduce motion"

/** How far the thumb is from the start of the track, without its padding of 4. */
const thumbAt = async (page: Page) => {
  const [track, thumb] = [await boxOf(page, "track"), await middleOf(page, "thumb")]
  return thumb.x - track.left - 4 - 10
}

/** A spring with the numbers of `thumb.x`, solved on its own: 800, 80 and 4 for stiffness, damping and mass. */
function thumbAfter(ms: number, from = 0, to = 20): number {
  // Its damping is that of 10 per second, and it swings with 10 per second too.
  const time = ms / 1000
  const left = (from - to) * Math.exp(-10 * time) * (Math.cos(10 * time) + Math.sin(10 * time))
  return to + left
}

const press = async (page: Page, part = "track") => {
  const { x, y } = await middleOf(page, part)
  await mouseTo(page, { x, y })
  await page.mouse.down()
  await page.mouse.up()
  await draw(page)
}

test.describe("the thumb of a Switch", () => {
  test("goes 20 on its own spring, and the fills fade with it", async ({ open }) => {
    await open("Switch", { with: { label } }, async (page) => {
      const fills = async () => [
        (await styleOf(page, "track", "background-color"))[0],
        (await styleOf(page, "thumb", "background-color"))[0],
      ]
      expect(await boxOf(page, "track")).toMatchObject({ width: 48, height: 28 })
      expect(await boxOf(page, "thumb")).toMatchObject({ width: 20, height: 20 })
      expect(await thumbAt(page)).toBeCloseTo(0, 2)
      const [off, on] = [
        [await colorOf(page, "outline"), await colorOf(page, "background")],
        [await colorOf(page, "primary-fill"), await colorOf(page, "primary-on")],
      ]
      expect(await fills()).toEqual(off)
      await press(page)
      expect(await fills()).toEqual(off)
      for (const [at, step] of [
        [50, 50],
        [100, 50],
        [200, 100],
      ] as const) {
        await wait(page, step)
        expect(await thumbAt(page), `after ${at} ms`).toBeCloseTo(thumbAfter(at), 1)
      }
      // The track takes 200 ms, and the thumb the 160 of every colour that has no other time.
      expect(await fills()).toEqual(on)
      await settle(page)
      expect(await thumbAt(page)).toBeCloseTo(20, 2)
    })
  })

  test("turns round on its way when the Switch is pressed twice within 50 ms", async ({ open }) => {
    await open("Switch", { with: { label } }, async (page) => {
      await press(page)
      await wait(page, 48)
      const there = await thumbAt(page)
      expect(there).toBeGreaterThan(1)
      await press(page)
      expect(await thumbAt(page)).toBeCloseTo(there, 2)
      // It takes its speed along, so it goes on for a moment before it comes back.
      await wait(page, 16)
      expect(await thumbAt(page)).toBeGreaterThan(there)
      await settle(page)
      expect(await thumbAt(page)).toBeCloseTo(0, 2)
      expect(await events(page)).toEqual([
        ["onCheckedChange", true],
        ["onCheckedChange", false],
      ])
      expect(await optionsNow(page)).toMatchObject({ checked: false })
    })
  })

  test("follows a value that the application sets, and jumps under reduced motion", async ({ open }) => {
    await open("Switch", { with: { label } }, async (page) => {
      await set(page, { checked: true })
      await wait(page, 100)
      expect(await thumbAt(page)).toBeCloseTo(thumbAfter(100), 1)
      await settle(page)
      expect(await thumbAt(page)).toBeCloseTo(20, 2)
      expect(await events(page)).toEqual([])
    })
    await open("Switch", { with: { label }, motion: "reduced" }, async (page) => {
      await press(page)
      expect(await thumbAt(page)).toBeCloseTo(20, 2)
    })
  })

  test("goes to the left where one reads from right to left", async ({ open }) => {
    await open("Switch", { with: { label, checked: true } }, async (page) => {
      await page.evaluate(() => (document.documentElement.dir = "rtl"))
      await settle(page)
      expect(await thumbAt(page)).toBeCloseTo(0, 2)
      await press(page)
      await settle(page)
      expect(await thumbAt(page)).toBeCloseTo(20, 2)
    })
  })

  test("shrinks to 0.9 while the Switch is held, and the track does not", async ({ open }) => {
    await open("Switch", { with: { label } }, async (page) => {
      await mouseTo(page, await middleOf(page, "track"))
      await page.mouse.down()
      await settle(page)
      expect(await styleOf(page, "thumb", "scale")).toEqual(["0.9"])
      expect(await boxOf(page, "track")).toMatchObject({ width: 48, height: 28 })
      await page.mouse.up()
      await settle(page)
      expect(await styleOf(page, "thumb", "scale")).toEqual(["1"])
    })
  })
})

test("a disabled Switch is dimmed once and as a whole, and answers nothing", async ({ open }) => {
  await open("Switch", { with: { label, checked: true, disabled: true } }, async (page) => {
    await press(page)
    expect(await statesOf(page, "track")).toEqual(["disabled"])
    expect(await events(page)).toEqual([])
    expect(await styleOf(page, "track", "opacity")).toEqual(["0.5"])
    expect(await styleOf(page, "thumb", "opacity", "scale")).toEqual(["1", "1"])
  })
})

test.describe("a finger on a Switch", () => {
  test("shows no hover and turns it on", async ({ open }) => {
    await open("Switch", { with: { label }, user: FINGER }, async (page) => {
      const touch = await finger(page)
      await touch.down(await middleOf(page, "track"))
      expect(await statesOf(page, "track")).toEqual(["pressed"])
      await touch.up()
      await settle(page)
      expect(await statesOf(page, "track")).toEqual([])
      expect(await events(page)).toEqual([["onCheckedChange", true]])
    })
  })

  test("that begins to scroll ends the pressed look and turns nothing on", async ({ open }) => {
    await open("in-a-list", { with: { kind: "switch" }, user: FINGER }, async (page) => {
      const touch = await finger(page)
      const { x, y } = await middleOf(page, "track")
      await touch.down({ x, y })
      expect(await statesOf(page, "track")).toEqual(["pressed"])
      for (const way of [8, 16, 24, 60, 120]) await touch.move({ x, y: y - way })
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(60)
      expect(await statesOf(page, "track")).toEqual([])
      await touch.up()
      await settle(page)
      expect(await events(page)).toEqual([])
    })
  })
})

test.describe("a Switch in a form", () => {
  const send = async (page: Page) => {
    await press(page, "control")
    return (await events(page)).at(-1)
  }

  test("sends `on` while it is on, and nothing while it is off", async ({ open }) => {
    await open("in-a-form", {}, async (page) => {
      expect(await send(page)).toEqual(["onSubmit", { sound: "on", note: "none" }])
      await press(page)
      expect(await send(page)).toEqual(["onSubmit", { motion: "on", sound: "on", note: "none" }])
      await press(page, "other")
      expect(await send(page)).toEqual(["onSubmit", { motion: "on", note: "none" }])
      await press(page)
      expect(await send(page)).toEqual(["onSubmit", { note: "none" }])
    })
  })

  test("sends nothing while it is disabled", async ({ open }) => {
    await open("in-a-form", {}, async (page) => {
      await press(page)
      await set(page, { disabled: true })
      expect(await send(page)).toEqual(["onSubmit", { sound: "on", note: "none" }])
    })
  })

  test("has the state it started with after a reset, and the application has it too", async ({ open }) => {
    await open("in-a-form", {}, async (page) => {
      const states = () =>
        page.getByRole("switch").evaluateAll((all) => all.map((one) => one.getAttribute("aria-checked")))
      expect(await states()).toEqual(["false", "true"])
      await press(page)
      await press(page, "other")
      expect(await states()).toEqual(["true", "false"])
      expect(await page.locator("output").textContent()).toBe("quiet")
      await press(page, "reset")
      expect(await states()).toEqual(["false", "true"])
      expect(await page.locator("output").textContent()).toBe("loud")
      expect(await send(page)).toEqual(["onSubmit", { sound: "on", note: "none" }])
    })
  })

  for (const [shadow, form] of [
    [true, "in a shadow root"],
    [false, "that gets it only when it is drawn"],
  ] as const)
    test(`has the state it started with after a reset of a form ${form}`, async ({ open }) => {
      await open("by-hand", { with: { shadow } }, async (page) => {
        const control = page.getByRole("switch", { name: label })
        await control.click()
        await expect(control).toBeChecked()
        await page.getByRole("button", { name: "Reset" }).click()
        await expect(control).not.toBeChecked()
      })
    })

  test("keeps its state when the application refuses the reset", async ({ open }) => {
    await open("in-a-form", {}, async (page) => {
      await page.evaluate(() =>
        document.querySelector("form")!.addEventListener("reset", (event) => event.preventDefault()),
      )
      await press(page)
      await press(page, "reset")
      await expect(page.getByRole("switch", { name: label })).toBeChecked()
    })
  })

  test("does not send the form on Enter or on a press", async ({ open }) => {
    await open("in-a-form", {}, async (page) => {
      await press(page)
      await page.getByRole("switch", { name: label }).press("Enter")
      expect(await events(page)).toEqual([])
      await expect(page.getByRole("switch", { name: label })).toBeChecked()
    })
  })
})

test("a press on the label of a Switch turns it on and gives it the focus", async ({ open }) => {
  await open("with-a-label", {}, async (page) => {
    await press(page, "label")
    expect(await events(page)).toEqual([["onPress", true]])
    // `id` stands on the element that takes the focus.
    expect(await page.evaluate(() => [document.activeElement?.id, document.activeElement?.role])).toEqual([
      "motion",
      "switch",
    ])
    await page.keyboard.press("Space")
    expect(await events(page)).toEqual([
      ["onPress", true],
      ["onPress", false],
    ])
  })
})

test("a Switch hands on the attributes that it does not know, and keeps what makes it a Switch", async ({
  open,
}) => {
  const given = { class: "mine", style: "margin-top: 3px", title: "Now", id: "one", type: "submit" }
  await open("Switch", { with: { label, ...given } }, async (page) => {
    const track = page.locator("#one")
    expect(await track.getAttribute("title")).toBe("Now")
    expect(await track.getAttribute("role")).toBe("switch")
    expect(await track.getAttribute("type")).toBe("button")
    expect(await track.evaluate((one) => getComputedStyle(one).marginTop)).toBe("3px")
    expect(await track.evaluate((one) => (one as HTMLElement).offsetWidth)).toBe(48)
    expect((await track.getAttribute("class"))!.split(" ")).toContain("mine")
  })
})
