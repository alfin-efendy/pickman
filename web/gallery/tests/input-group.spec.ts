// What a case of Input Group cannot say: where its parts stand and who gives way in a narrow room, what a press
// beside the text does, and what becomes of a Button that is held while the group changes. It runs in three
// browsers. What only Chromium lets a test do stands in fields-told.spec.ts.

import type { Page } from "@playwright/test"

import {
  boxOf,
  colorOf,
  draw,
  events,
  expect,
  finger,
  FINGER,
  isAtRest,
  middleOf,
  mouseTo,
  set,
  settle,
  statesOf,
  styleOf,
  test,
  wait,
  type Box,
} from "./controls/controls"

const GROUP = "an-input-group"
const BOTH = { start: "$", end: "per day" }
const RESET = { label: "Reset" }

const part = (page: Page, name: string) => page.locator(`[data-part="${name}"]`).first()
const isFocused = (page: Page, name = "control") =>
  part(page, name).evaluate((element) => document.activeElement === element)
const nobodyHasFocus = (page: Page) => page.evaluate(() => document.activeElement === document.body)

const lineIn = async (page: Page, token: string, width: number) =>
  `${await colorOf(page, token)} 0px 0px 0px ${width}px inset`

/** The Input tells when it gets the focus and when it loses it. */
const focusTold = async (page: Page) =>
  (await events(page)).flatMap(([event, what]) => (event === "onOther" ? [what] : []))
const pressed = async (page: Page) =>
  (await events(page)).flatMap(([event, what]) => (event === "onPress" ? [what] : []))

/** Presses at a point, and lets go at another one if there is one. */
async function press(page: Page, from: { x: number; y: number }, to = from) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await draw(page)
  await page.mouse.move(to.x, to.y)
  await page.mouse.up()
  await draw(page)
}

const caretOf = (page: Page) =>
  part(page, "control").evaluate((element: HTMLInputElement) => [
    element.selectionStart,
    element.selectionEnd,
  ])

/** The middle of the room between two parts that stand beside each other. */
async function between(page: Page, one: string, other: string) {
  const [a, b] = [await boxOf(page, one), await boxOf(page, other)]
  const [left, right] = a.left < b.left ? [a, b] : [b, a]
  return { x: (left.right + right.left) / 2, y: a.top + a.height / 2 }
}

test.describe("the frame of an Input Group", () => {
  test("shows the focus of the Input, and a Button shows its own", async ({ open }) => {
    await open(GROUP, { with: { ...BOTH, endButtons: [RESET] } }, async (page) => {
      expect(await styleOf(page, "frame", "box-shadow")).toEqual([await lineIn(page, "border", 1)])
      await part(page, "control").focus()
      await settle(page)
      expect(await styleOf(page, "frame", "box-shadow")).toEqual([await lineIn(page, "ring", 2)])
      expect(await styleOf(page, "control", "box-shadow", "outline-style")).toEqual(["none", "none"])
      await page.keyboard.press("Tab")
      await settle(page)
      expect(await isFocused(page, "button/Reset")).toBe(true)
      expect(await styleOf(page, "frame", "box-shadow")).toEqual([await lineIn(page, "border", 1)])
      expect(await styleOf(page, "button/Reset", "outline-style", "outline-color")).toEqual([
        "solid",
        await colorOf(page, "ring"),
      ])
    })
  })

  test("shows the pointer wherever it is inside, over a Button too", async ({ open }) => {
    await open(GROUP, { with: { ...BOTH, endButtons: [RESET] } }, async (page) => {
      for (const name of ["startText", "control", "endText", "button/Reset"]) {
        await mouseTo(page, await middleOf(page, name))
        expect(await statesOf(page, "frame"), name).toEqual(["hover"])
      }
      expect(await statesOf(page, "button/Reset")).toEqual(["hover"])
      await mouseTo(page, { x: 2, y: 2 })
      expect(await statesOf(page, "frame")).toEqual([])
    })
  })

  test("alone shows an error, and moves with all that stands in it", async ({ open }) => {
    await open(GROUP, { with: { ...BOTH, endButtons: [RESET] } }, async (page) => {
      const names = ["frame", "startText", "control", "button/Reset"]
      const places = async () =>
        (await Promise.all(names.map((name) => boxOf(page, name)))).map((b) => b.left)
      const before = await places()
      await set(page, { own: { invalid: true } })
      await wait(page, 75)
      const now = await places()
      for (const [index, left] of now.entries()) expect(left - before[index]!).toBeCloseTo(-6, 1)
      await settle(page)
      expect(await styleOf(page, "frame", "box-shadow", "outline-color")).toEqual([
        await lineIn(page, "destructive-outline", 1),
        await colorOf(page, "destructive-tint-hover"),
      ])
      expect(await styleOf(page, "control", "box-shadow", "outline-style")).toEqual(["none", "none"])
      expect(await part(page, "button/Reset").getAttribute("aria-invalid")).toBe(null)
    })
  })

  test("is as wide as its parent allows, and 208 where that sets no limit", async ({ open }) => {
    for (const ends of [
      BOTH,
      { endButtons: [RESET] },
      { startButtons: [RESET], endButtons: [{ label: "Go" }] },
    ])
      await open(GROUP, { with: { ...ends, room: "fit-content" } }, async (page) => {
        expect((await boxOf(page, "frame")).width).toBeCloseTo(208, 1)
        await set(page, { room: "400px" })
        expect((await boxOf(page, "frame")).width).toBeCloseTo(400, 1)
        expect((await boxOf(page, "frame")).height).toBe(40)
      })
  })

  test("shows the focus and an error by its shape where the system chooses the colours", async ({ open }) => {
    const user = { forcedColors: "active" as const }
    await open(GROUP, { with: { ...BOTH, endButtons: [RESET] }, user }, async (page) => {
      const shape = async () =>
        (await styleOf(page, "frame", "outline-style", "outline-width", "box-shadow")).join(" ")
      const rest = await shape()
      await part(page, "button/Reset").focus()
      await settle(page)
      expect(await shape()).toBe(rest)
      await part(page, "control").focus()
      await settle(page)
      const focus = await shape()
      await set(page, { own: { invalid: true } })
      await settle(page)
      expect(new Set([rest, focus, await shape()]).size).toBe(3)
    })
  })
})

/** Where an end begins and what lies between its parts, in the direction of reading. */
async function gapsOf(page: Page, names: string[], isTurned: boolean) {
  const boxes = await Promise.all(names.map((name) => boxOf(page, name)))
  const [near, far] = isTurned ? (["right", "left"] as const) : (["left", "right"] as const)
  return boxes.slice(1).map((box, index) => Math.abs(box[near] - boxes[index]![far]))
}

for (const dir of ["ltr", "rtl"] as const) {
  const isTurned = dir === "rtl"

  test.describe(`the parts of an Input Group, ${dir}`, () => {
    /** The distance between an edge of the frame and what stands there. */
    const inside = async (page: Page, first: string, last: string) => {
      const [frame, one, other] = [
        await boxOf(page, "frame"),
        await boxOf(page, first),
        await boxOf(page, last),
      ]
      return isTurned
        ? [frame.right - one.right, other.left - frame.left]
        : [one.left - frame.left, frame.right - other.right]
    }

    test("stand 16 from the edge and 8 apart at an end with a text or an icon", async ({ open }) => {
      const icons = { startIcon: "search", endIcon: "info" }
      await open(GROUP, { with: { ...BOTH, ...icons, dir } }, async (page) => {
        expect(await inside(page, "startIcon", "endIcon")).toEqual([16, 16])
        const names = ["startIcon", "startText", "control", "endText", "endIcon"]
        for (const gap of await gapsOf(page, names, isTurned)) expect(gap).toBeCloseTo(8, 1)
        expect(await boxOf(page, "startIcon")).toMatchObject({ width: 16, height: 16 })
      })
      await open(GROUP, { with: { dir } }, async (page) => {
        expect(await inside(page, "control", "control")).toEqual([16, 16])
      })
    })

    test("stand 4 from the edge and 4 apart at an end with Buttons, and 8 from the Input", async ({
      open,
    }) => {
      const startButtons = [{ label: "One" }, { label: "Two" }]
      const endButtons = [{ label: "Three" }, { label: "Four" }]
      const icons = { startIcon: "search", endIcon: "info" }
      await open(GROUP, { with: { dir, startButtons, endButtons, room: "600px" } }, async (page) => {
        for (const edge of await inside(page, "button/One", "button/Four")) expect(edge).toBeCloseTo(4, 1)
        const names = ["button/One", "button/Two", "control", "button/Three", "button/Four"]
        const [one, two, three, four] = await gapsOf(page, names, isTurned)
        for (const [gap, is] of [
          [one, 4],
          [two, 8],
          [three, 8],
          [four, 4],
        ] as const)
          expect(gap).toBeCloseTo(is, 1)
        await set(page, { ...BOTH, ...icons })
        const all = ["button/One", "button/Two", "startIcon", "startText", "control"]
        const behind = ["control", "endText", "endIcon", "button/Three", "button/Four"]
        const gaps = [...(await gapsOf(page, all, isTurned)), ...(await gapsOf(page, behind, isTurned))]
        for (const [index, is] of [4, 4, 4, 8, 8, 4, 4, 4].entries()) expect(gaps[index]).toBeCloseTo(is, 1)
      })
    })

    test("are reached with Tab and read as one sees them", async ({ open }) => {
      const [startButtons, endButtons] = [[{ label: "One" }, { label: "Two" }], [{ label: "Three" }]]
      const icons = { startIcon: "search", endIcon: "info" }
      const around = { with: { dir, ...BOTH, ...icons, startButtons, endButtons, room: "600px" } }
      await open(GROUP, around, async (page) => {
        await part(page, "other").focus()
        for (const name of ["button/One", "button/Two", "control", "button/Three"]) {
          await page.keyboard.press("Tab")
          expect(await isFocused(page, name), name).toBe(true)
        }
        // The order of the page is the one in which a screen reader goes through it.
        const names = await page
          .locator('[data-part="frame"] [data-part]')
          .evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset["part"]))
        const inOrder = [
          "button/One",
          "button/Two",
          "startEntries",
          "startIcon",
          "startText",
          "control",
          "endEntries",
          "endText",
          "endIcon",
        ]
        expect(names.filter((name) => !["label", "icon"].includes(name!))).toEqual([
          ...inOrder,
          "button/Three",
        ])
      })
    })
  })
}

test.describe("a press beside the text of an Input Group", () => {
  const around = { with: { ...BOTH, startIcon: "search", endButtons: [RESET] } }
  const places = async (page: Page) => ({
    text: await middleOf(page, "startText"),
    icon: await middleOf(page, "startIcon"),
    gap: await between(page, "startIcon", "startText"),
    "padding at the start": { ...(await middleOf(page, "frame")), x: (await boxOf(page, "frame")).left + 6 },
    "ground beside a Button": await between(page, "endText", "button/Reset"),
    "ground above the text": {
      ...(await middleOf(page, "startText")),
      y: (await boxOf(page, "frame")).top + 3,
    },
  })

  test("gives the Input the focus, with the caret where it was and nothing selected", async ({ open }) => {
    await open(GROUP, around, async (page) => {
      for (const [name, at] of Object.entries(await places(page))) {
        await part(page, "control").evaluate((element: HTMLInputElement) => element.setSelectionRange(2, 2))
        await part(page, "other").focus()
        await press(page, at)
        expect(await isFocused(page), name).toBe(true)
        expect(await caretOf(page), name).toEqual([2, 2])
      }
    })
  })

  test("does not take the focus from the Input for a moment, and selects nothing", async ({ open }) => {
    await open(GROUP, around, async (page) => {
      await part(page, "control").focus()
      for (const [name, at] of Object.entries(await places(page))) {
        await part(page, "control").evaluate((element: HTMLInputElement) => element.select())
        await press(page, at)
        expect(await focusTold(page), name).toEqual(["focus"])
        expect(await isFocused(page), name).toBe(true)
        const [from, to] = await caretOf(page)
        expect(from, name).toBe(to)
        await page.mouse.dblclick(at.x, at.y)
        expect(await page.evaluate(() => getSelection()!.toString()), name).toBe("")
      }
    })
  })

  test("counts only when it ends on the same ground, or on the Input", async ({ open }) => {
    await open(GROUP, around, async (page) => {
      const { text, gap, icon } = await places(page)
      const frame = await boxOf(page, "frame")
      const elsewhere = {
        "a Button": await middleOf(page, "button/Reset"),
        "above the frame": { x: text.x, y: frame.top - 6 },
      }
      for (const [name, to] of Object.entries(elsewhere)) {
        await press(page, text, to)
        expect(await isFocused(page), name).toBe(false)
        await press(page, to, text)
        expect(await isFocused(page), `from ${name}`).toBe(false)
        await part(page, "other").focus()
      }
      expect(await pressed(page)).toEqual([])
      // The texts, the icons and what lies between them are one piece.
      const input = await middleOf(page, "control")
      for (const to of [gap, icon, input, await between(page, "endText", "button/Reset")]) {
        await press(page, text, to)
        expect(await isFocused(page)).toBe(true)
        await part(page, "other").focus()
      }
    })
  })

  test("leaves a selection alone that is drawn from the Input to beside it", async ({ open }) => {
    await open(GROUP, around, async (page) => {
      const input = await boxOf(page, "control")
      const y = input.top + input.height / 2
      await press(page, { x: input.left + 60, y }, await middleOf(page, "startIcon"))
      const [from, to] = await caretOf(page)
      expect([from, to]).toEqual([0, 5])
    })
  })

  test("reaches a readOnly Input, and does nothing in a disabled group", async ({ open }) => {
    await open(GROUP, { with: { ...around.with, own: { readOnly: true } } }, async (page) => {
      await press(page, await middleOf(page, "endText"))
      expect(await isFocused(page)).toBe(true)
      await press(page, await middleOf(page, "button/Reset"))
      expect(await pressed(page)).toEqual(["Reset"])
    })
    await open(GROUP, { with: { ...around.with, own: { disabled: true } } }, async (page) => {
      for (const at of Object.values(await places(page))) {
        await press(page, at)
        expect(await nobodyHasFocus(page)).toBe(true)
      }
      expect(await events(page)).toEqual([])
    })
  })

  test("reaches it on a page that is zoomed", async ({ open }) => {
    await open(GROUP, around, async (page) => {
      await page.evaluate(() => document.documentElement.style.setProperty("zoom", "1.5"))
      const box = (await part(page, "startText").boundingBox())!
      await press(page, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
      expect(await isFocused(page)).toBe(true)
    })
  })
})

test.describe("a disabled Input Group", () => {
  const buttons = { startButtons: [{ label: "One" }], endButtons: [RESET] }
  const names = ["button/One", "button/Reset"]

  test("dims its frame once, and its Buttons do nothing", async ({ open }) => {
    for (const off of [{ own: { disabled: true } }, { fieldsetDisabled: true }])
      await open(GROUP, { with: { ...BOTH, ...buttons, ...off } }, async (page) => {
        expect(await styleOf(page, "frame", "opacity")).toEqual(["0.5"])
        for (const name of ["startText", "control", ...names])
          expect(await styleOf(page, name, "opacity"), name).toEqual(["1"])
        for (const name of names) {
          await press(page, await middleOf(page, name))
          await part(page, name).evaluate((element) => element.focus())
          expect(await nobodyHasFocus(page), name).toBe(true)
        }
        expect(await events(page)).toEqual([])
        expect(await statesOf(page, "button/Reset")).toEqual([])
        await set(page, { own: {}, fieldsetDisabled: false })
        expect(await styleOf(page, "frame", "opacity")).toEqual(["1"])
        await press(page, await middleOf(page, "button/Reset"))
        expect(await pressed(page)).toEqual(["Reset"])
      })
  })

  test("is one from its first frame on, before the Input too", async ({ open }) => {
    await open(GROUP, { with: { own: {} } }, async (page) => {
      const seen = await page.evaluate((buttons) => {
        const { stage } = window as never as { stage: { set: (options: object) => unknown } }
        void stage.set({ ...buttons, own: { disabled: true } })
        return [...document.querySelectorAll<HTMLButtonElement>('[data-part^="button/"]')].map(
          (one) => one.disabled,
        )
      }, buttons)
      expect(seen).toEqual([true, true])
    })
  })

  test("takes a link out of the order of Tab, whatever place the application gave it", async ({ open }) => {
    const endButtons = [{ ...RESET, href: "#reset", tabindex: 0 }]
    await open(GROUP, { with: { endButtons } }, async (page) => {
      await part(page, "button/Reset").focus()
      await set(page, { own: { disabled: true } })
      expect(await isFocused(page, "button/Reset")).toBe(false)
      await part(page, "button/Reset").evaluate((element) => element.focus())
      expect(await isFocused(page, "button/Reset")).toBe(false)
      await part(page, "other").focus()
      await page.keyboard.press("Tab")
      expect(await page.locator(":focus").textContent()).toBe("Behind")
    })
  })

  test("dims a Button that is disabled alone, and readOnly disables none", async ({ open }) => {
    const endButtons = [{ ...RESET, disabled: true }, { label: "Go" }]
    await open(GROUP, { with: { endButtons, own: { readOnly: true } } }, async (page) => {
      expect(await styleOf(page, "button/Reset", "opacity")).toEqual(["0.5"])
      expect(await styleOf(page, "button/Go", "opacity")).toEqual(["1"])
      expect(await styleOf(page, "frame", "opacity")).toEqual(["1"])
      await press(page, await middleOf(page, "button/Reset"))
      expect(await events(page)).toEqual([])
    })
  })

  for (const kind of ["button", "link"] as const)
    test(`takes the press and the focus from a ${kind} that is held when it becomes one`, async ({
      open,
    }) => {
      const endButtons = [{ ...RESET, ...(kind === "link" && { href: "#reset" }) }]
      for (const how of ["mouse", "Space", "Enter"] as const)
        await open(GROUP, { with: { endButtons } }, async (page) => {
          const { x, y } = await middleOf(page, "button/Reset")
          if (how === "mouse") {
            await page.mouse.move(x, y)
            await page.mouse.down()
          } else {
            await part(page, "button/Reset").focus()
            if (how === "Space") await page.keyboard.down("Space")
          }
          await set(page, { own: { disabled: true } })
          expect(await isFocused(page, "button/Reset"), how).toBe(false)
          if (how === "mouse") await page.mouse.up()
          else if (how === "Space") await page.keyboard.up("Space")
          else await page.keyboard.press("Enter")
          await draw(page)
          expect(await pressed(page), how).toEqual([])
          expect(new URL(page.url()).hash, how).toBe("")
          expect(await isFocused(page, "button/Reset"), how).toBe(false)
          // It has no focus any more when it can be pressed again.
          await set(page, { own: {} })
          expect(await isFocused(page, "button/Reset"), how).toBe(false)
        })
    })
})

test.describe("a Button of an Input Group that is held while the others change", () => {
  const two = [{ label: "Save" }, { label: "Wipe" }]

  test("does not press the one that takes its element", async ({ open }) => {
    for (const how of ["mouse", "Space"] as const)
      await open(GROUP, { with: { startButtons: two, keyed: false } }, async (page) => {
        const { x, y } = await middleOf(page, "button/Save")
        if (how === "mouse") {
          await page.mouse.move(x, y)
          await page.mouse.down()
        } else {
          await part(page, "button/Save").focus()
          await page.keyboard.down("Space")
        }
        await set(page, { startButtons: [two[1]] })
        if (how === "mouse") await page.mouse.up()
        else await page.keyboard.up("Space")
        await draw(page)
        expect(await pressed(page), how).toEqual([])
        // The next press is its own.
        await press(page, await middleOf(page, "button/Wipe"))
        await part(page, "button/Wipe").focus()
        await page.keyboard.press("Space")
        await page.keyboard.press("Enter")
        expect(await pressed(page), how).toEqual(["Wipe", "Wipe", "Wipe"])
      })
  })

  test("does not press the next one with the same Enter", async ({ open }) => {
    await open(GROUP, { with: { startButtons: two, keyed: false } }, async (page) => {
      await part(page, "button/Save").focus()
      await page.keyboard.down("Enter")
      expect(await pressed(page)).toEqual(["Save"])
      await set(page, { startButtons: [two[1]] })
      expect(await isFocused(page, "button/Wipe")).toBe(true)
      // A key that is held comes again and again.
      await page.keyboard.down("Enter")
      await page.keyboard.up("Enter")
      expect(await pressed(page)).toEqual(["Save"])
    })
  })

  test("presses nothing when it has moved away, and counts while it is still under the pointer", async ({
    open,
  }) => {
    await open(GROUP, { with: { endButtons: [two[0]] } }, async (page) => {
      const { x, y } = await middleOf(page, "button/Save")
      await page.mouse.move(x, y)
      await page.mouse.down()
      await set(page, { endButtons: [two[0], { label: "Something longer" }] })
      expect((await boxOf(page, "button/Save")).right).toBeLessThan(x)
      await page.mouse.up()
      expect(await pressed(page)).toEqual([])
      // The other Buttons get narrower and move it to the right, by how much depends on the letters of the system. Its
      // end lies over the place where it was all the same.
      const at = (await boxOf(page, "button/Save")).right - 8
      await page.mouse.move(at, y)
      await page.mouse.down()
      await set(page, { startButtons: [{ label: "Go" }] })
      const moved = await boxOf(page, "button/Save")
      expect(moved.right - 8).toBeGreaterThan(at)
      expect(moved.left).toBeLessThan(at)
      await page.mouse.up()
      expect(await pressed(page)).toEqual(["Save"])
    })
  })

  test("is pressed by a script and by a screen reader, whatever was held before", async ({ open }) => {
    await open(GROUP, { with: { endButtons: two } }, async (page) => {
      await press(page, await middleOf(page, "button/Save"))
      await part(page, "button/Wipe").evaluate((element) => (element as HTMLElement).click())
      expect(await pressed(page)).toEqual(["Save", "Wipe"])
      // Some have the browser make a click like that of a mouse, but no pointer goes down for it.
      await part(page, "button/Save").evaluate((element) => {
        const { left, top } = element.getBoundingClientRect()
        const at = { bubbles: true, cancelable: true, detail: 1, clientX: left + 9, clientY: top + 9 }
        for (const type of ["mousedown", "mouseup", "click"]) element.dispatchEvent(new MouseEvent(type, at))
      })
      expect(await pressed(page)).toEqual(["Save", "Wipe", "Save"])
    })
  })
})

test("the focus stays with a Button and with the Input when texts, icons and Buttons come beside them", async ({
  open,
}) => {
  const more = {
    ...{ ...BOTH, startIcon: "search", endIcon: "info" },
    startButtons: [{ label: "New" }, { label: "One" }],
    endButtons: [{ label: "More" }, RESET],
  }
  const around = { with: { startButtons: [{ label: "One" }], endButtons: [RESET], room: "600px" } }
  for (const name of ["button/One", "control", "button/Reset"])
    await open(GROUP, around, async (page) => {
      await part(page, name).focus()
      await set(page, more)
      expect(await isFocused(page, name), name).toBe(true)
      await set(page, { ...more, startButtons: [{ label: "One" }], start: undefined, endIcon: undefined })
      expect(await isFocused(page, name), name).toBe(true)
      expect(await focusTold(page)).toEqual(name === "control" ? ["focus"] : [])
    })
})

test("an empty text and an empty list of Buttons count as none", async ({ open }) => {
  const none = { start: "", end: " ", startButtons: [], endButtons: [] }
  await open(GROUP, { with: none }, async (page) => {
    expect(await page.locator('[data-part="startText"], [data-part="endText"]').count()).toBe(0)
    expect(await part(page, "control").getAttribute("aria-describedby")).toBe(null)
    const [frame, input] = [await boxOf(page, "frame"), await boxOf(page, "control")]
    expect([input.left - frame.left, frame.right - input.right]).toEqual([16, 16])
    await set(page, { endButtons: [RESET] })
    const reset = await boxOf(page, "button/Reset")
    expect(frame.right - reset.right).toBeCloseTo(4, 1)
    expect(reset.left - (await boxOf(page, "control")).right).toBeCloseTo(8, 1)
  })
})

/** Of each text of a group: its room, its whole width, that of its first letter and of an ellipsis, and what it shows. */
const cutTexts = (page: Page) =>
  page.locator('[data-part="frame"] [data-cut-text]').evaluateAll((all) =>
    all.map((one) => {
      const letters = document.createRange()
      letters.selectNodeContents(one)
      const whole = letters.getBoundingClientRect().width
      letters.setEnd(one.firstChild!, 0)
      letters.setEnd(one.firstChild!, 1)
      const first = letters.getBoundingClientRect().width
      const probe = one.cloneNode() as HTMLElement
      probe.removeAttribute("data-dots")
      probe.textContent = "…"
      probe.style.cssText = "position: fixed; min-width: 0; width: max-content"
      one.after(probe)
      const dots = probe.getBoundingClientRect().width
      probe.remove()
      const { width } = one.getBoundingClientRect()
      const isAlone = getComputedStyle(one, "::before").content.includes("…")
      return { words: one.textContent, isButton: !!one.closest("button"), width, whole, first, dots, isAlone }
    }),
  )

test.describe("the room of an Input Group", () => {
  const ICON = 16

  /** Shares the room as pin F15 does: `needs` are the widths that the Buttons want, `least` those that they keep. */
  function share(room: number, needs: number[], least: number[], texts: number[]) {
    const atMost = Math.max(
      (room * 2) / 3,
      least.reduce((sum, one) => sum + one, 0),
    )
    const sum = (cap: number) =>
      needs.reduce((all, need, index) => all + Math.max(least[index]!, Math.min(need, cap)), 0)
    let [low, high] = [0, Math.max(...needs, 0)]
    for (let round = 0; round < 60; round++) {
      const middle = (low + high) / 2
      if (sum(middle) > atMost) high = middle
      else low = middle
    }
    const cap = sum(Math.max(...needs, 0)) <= atMost ? Infinity : low
    const buttons = needs.map((need, index) => Math.max(least[index]!, Math.min(need, cap)))
    // Where the Buttons at their smallest take all of it, only the caret has a place.
    const rest = Math.max(0, room - buttons.reduce((all, one) => all + one, 0))
    const [start = 0, end = 0] = texts
    const first = Math.min(start, rest / 2)
    const last = Math.min(end, rest / 2 - first)
    return { buttons, texts: [first, last], input: Math.max(1, rest - first - last) }
  }

  const SCALES = [1, 2]
  const WIDTHS = [240, 320, 480, 700]
  const cases = {
    "a long Button": { endButtons: [{ label: "Replace the key for this project" }] },
    "two Buttons at one end": { endButtons: [{ label: "Go" }, { label: "Replace the key" }] },
    "Buttons at both ends": {
      startButtons: [{ label: "Everywhere in this project" }],
      endButtons: [{ label: "Go" }, { label: "Replace the key" }],
    },
    "Buttons with icons, and icons beside": {
      startButtons: [{ label: "Look", icon: "search" }],
      endButtons: [{ label: "Replace it", icon: "copy" }],
      startIcon: "search",
      endIcon: "info",
    },
    "no Button": { start: "The amount in dollars", end: "for each day of a month" },
  }

  for (const [name, options] of Object.entries(cases))
    test(`is shared between ${name} and the Input, which always keeps some`, async ({ open }) => {
      const given = { ...BOTH, ...options }
      const { startButtons = [], endButtons = [] } = given as {
        startButtons?: { label: string }[]
        endButtons?: { label: string }[]
      }
      const labels = [...startButtons, ...endButtons].map(({ label }) => `button/${label}`)
      const ends = [startButtons.length, endButtons.length]
      const icons = ["startIcon", "endIcon"].map((icon) => icon in given)
      for (const textScale of SCALES)
        for (const wrapped of [false, true])
          await open(GROUP, { with: { ...given, wrapped, room: "3000px" }, textScale }, async (page) => {
            const widths = async (names: string[]) =>
              (await Promise.all(names.map((one) => boxOf(page, one)))).map(({ width }) => width)
            const [needs, texts] = [await widths(labels), await widths(["startText", "endText"])]
            await set(page, { room: "1px" })
            const least = await widths(labels)
            // The paddings, the icons, and a gap behind each part: 4 at an end with Buttons, but 8 at the Input.
            const fixed = ends.reduce((all, count, index) => {
              const gap = count > 0 ? 4 : 8
              const beside = icons[index] ? ICON * textScale + gap : 0
              return all + (count > 0 ? 4 : 16) + count * 4 + beside + 8
            }, 0)
            for (const width of WIDTHS) {
              await set(page, { room: `${width}px` })
              const where = `${width} wide at ${textScale}, ${wrapped ? "wrapped" : "bare"}`
              const expected = share(width - fixed, needs, least, texts)
              const frame = await boxOf(page, "frame")
              const found = {
                buttons: await widths(labels),
                texts: await widths(["startText", "endText"]),
                input: (await boxOf(page, "control")).width,
              }
              const flat = ({ buttons, texts, input }: typeof found) => [...buttons, ...texts, input]
              for (const [index, is] of flat(found).entries())
                expect(Math.abs(is - flat(expected)[index]!), `${where}, ${index}`).toBeLessThan(0.6)
              // Even at their smallest, the Buttons need more here than there is: a limit of F15.
              if (least.reduce((all, one) => all + one, 0) > (width - fixed) * (2 / 3)) continue
              expect(found.input, where).toBeGreaterThan(8)
              const boxes: Box[] = await Promise.all(
                [...labels, "startText", "control", "endText"].map((one) => boxOf(page, one)),
              )
              for (const { left, right } of boxes) {
                expect(left, where).toBeGreaterThanOrEqual(frame.left)
                expect(right, where).toBeLessThanOrEqual(frame.right + 0.02)
              }
            }
          })
    })

  test("ends a text with an ellipsis, and keeps all of it for a screen reader", async ({ open }) => {
    const end = "per day, for this project only"
    await open(GROUP, { with: { start: "$", end, room: "240px" } }, async (page) => {
      const [overflow, wraps] = await styleOf(page, "endText", "text-overflow", "white-space")
      expect([overflow, wraps]).toEqual(["ellipsis", "nowrap"])
      const isCut = await part(page, "endText").evaluate((one) => one.scrollWidth > one.clientWidth)
      expect(isCut).toBe(true)
      expect(await part(page, "endText").textContent()).toBe(end)
      expect((await boxOf(page, "startText")).width).toBeGreaterThan(5)
    })
  })

  test("shows a letter and the ellipsis of a text, or the ellipsis alone, and no Button is empty", async ({
    open,
  }) => {
    const endButtons = [{ label: "Go" }, { label: "Wipe it" }, { label: "Replace the key" }]
    const given = { start: "The amount", end: "per day", endButtons }
    await open(GROUP, { with: given }, async (page) => {
      const seen = new Set<string>()
      for (let room = 480; room >= 160; room -= 16) {
        await set(page, { room: `${room}px` })
        for (const { words, isButton, width, whole, first, dots, isAlone } of await cutTexts(page)) {
          const isCut = whole > width + 0.2
          const what = `${words} in ${room}: ${width} of ${whole}`
          expect(isAlone, what).toBe(isCut && first + dots > width + 0.2)
          if (isButton) expect(width, what).toBeGreaterThanOrEqual(Math.min(whole, dots) - 0.1)
          if (words === "Go") expect(isCut, what).toBe(false)
          seen.add(isAlone ? "alone" : isCut ? "cut" : "whole")
        }
      }
      expect([...seen].sort()).toEqual(["alone", "cut", "whole"])
    })
  })

  // Where a system draws letters in whole pixels, as Chromium does on Linux, a zoom gives them other widths. So what holds
  // is asked of the letters as they are drawn, and not of those without the zoom.
  const SCALED = {
    "no zoom": "",
    "a zoom of 2": "zoom: 2",
    "a zoom of a half": "zoom: 0.5",
    "a zoom of 1.25": "zoom: 1.25",
    "a scale of 2": "scale: 2",
  }
  for (const [name, style] of Object.entries(SCALED))
    test(`shows the ellipsis alone exactly where no letter fits beside it, under ${name}`, async ({
      open,
    }) => {
      const given = { start: "The amount", end: "Several words", endButtons: [{ label: "Wipe files" }] }
      await open(GROUP, { with: given }, async (page) => {
        await page.locator("fieldset").evaluate((it, style) => {
          it.setAttribute("style", `${style}; transform-origin: 0 0`)
        }, style)
        const seen = new Set<boolean>()
        for (let room = 330; room >= 100; room -= 1) {
          await set(page, { room: `${room}px` })
          for (const { words, width, whole, first, dots, isAlone } of await cutTexts(page)) {
            // Up to 0.2 is rounding, where both are right.
            const lacks = Math.min(whole, first + dots) - width
            if (lacks > 0 && lacks <= 0.2) continue
            expect(isAlone, `${words} in ${room}: ${width} for ${first} and ${dots}`).toBe(lacks > 0)
            seen.add(isAlone)
          }
        }
        expect(seen.size).toBe(2)
      })
    })

  for (const dir of ["ltr", "rtl"] as const)
    test(`shows the Button with the focus where there is no room for all of them, ${dir}`, async ({
      open,
    }) => {
      const labels = ["Save it", "Replace it", "Delete it"]
      const endButtons = labels.map((label) => ({ label, icon: "copy" }))
      const given = { ...BOTH, startIcon: "info", endIcon: "info", endButtons, room: "260px", dir }
      await open(GROUP, { with: given, textScale: 2 }, async (page) => {
        const names = labels.map((label) => `button/${label}`)
        const all = async () => (await Promise.all(names.map((name) => boxOf(page, name)))).map((b) => b.left)
        /** How far the Button and its focus line stand out of the frame, which has nothing to scroll with. */
        const beyond = (name: string) =>
          page.evaluate((name) => {
            const frame = document.querySelector<HTMLElement>('[data-part="frame"]')!
            const [room, own] = [frame, document.querySelector(`[data-part="${name}"]`)!].map((one) =>
              one.getBoundingClientRect(),
            )
            const line = 2
            const out = Math.max(room!.left - own!.left + line, own!.right + line - room!.right)
            return [Math.max(0, Math.round(out)), frame.offsetHeight - frame.clientHeight, frame.scrollTop]
          }, name)
        const rest = await all()
        await part(page, "control").focus()
        for (const name of names) {
          await page.keyboard.press("Tab")
          expect(await isFocused(page, name), name).toBe(true)
          await settle(page)
          expect.soft(await beyond(name), name).toEqual([0, 0, 0])
        }
        // Back to the Input, and out of the group from the last Button: the row stands as before.
        await part(page, "control").focus()
        expect(await all()).toEqual(rest)
        await part(page, names[2]!).focus()
        expect.soft(await beyond(names[2]!), "a script gives it the focus").toEqual([0, 0, 0])
        // A narrower window can hide that very Button without another change of focus.
        await set(page, { room: "500px" })
        await draw(page)
        await set(page, { room: given.room })
        await expect.poll(() => beyond(names[2]!)).toEqual([0, 0, 0])
        await part(page, "other").focus()
        expect(await all()).toEqual(rest)
      })
    })

  for (const dir of ["ltr", "rtl"] as const)
    test(`shows the Input with the focus behind Buttons that take all the room, ${dir}`, async ({ open }) => {
      const names = ["One", "Two", "Three", "Four", "Five", "Six"]
      const buttons = names.map((label) => ({ label, size: "iconSm", icon: "copy" }))
      for (const [atStart, room] of [
        [6, "120px"],
        [6, "208px"],
        [3, "100px"],
      ] as const) {
        const [startButtons, endButtons] = [buttons.slice(0, atStart), buttons.slice(atStart)]
        await open(GROUP, { with: { startButtons, endButtons, room, dir } }, async (page) => {
          const all = async () =>
            (await Promise.all(names.map((name) => boxOf(page, `button/${name}`)))).map(({ left }) => left)
          /** Whether all of the Input stands in the frame, with room for its caret. */
          const isSeen = async () => {
            const [frame, own] = [await boxOf(page, "frame"), await boxOf(page, "control")]
            return own.width >= 1 && own.left >= frame.left && own.right <= frame.right
          }
          const rest = await all()
          expect(await isSeen()).toBe(false)
          for (const name of names.slice(0, atStart)) {
            await page.keyboard.press("Tab")
            // The first Tab goes to what stands before the group.
            if (!(await isFocused(page, `button/${name}`))) await page.keyboard.press("Tab")
            expect(await isFocused(page, `button/${name}`), name).toBe(true)
          }
          await page.keyboard.press("Tab")
          expect(await isFocused(page)).toBe(true)
          await settle(page)
          expect(await isSeen(), `by Tab, ${atStart} in ${room}`).toBe(true)
          await page.keyboard.type("1")
          await settle(page)
          expect(await isSeen(), "while the user types").toBe(true)
          await part(page, "other").focus()
          expect(await all()).toEqual(rest)
          await part(page, "control").focus()
          await settle(page)
          expect(await isSeen(), "by the application").toBe(true)
          await part(page, "other").focus()
          expect(await all()).toEqual(rest)
        })
      }
    })

  test.describe("without room for its Buttons", () => {
    const names = ["One", "Two", "Three", "Four", "Five", "Six"]
    const icons = names.map((label) => ({ label, size: "iconSm", icon: "copy" }))
    const inRow = (atStart: number, room: string, more = {}) => ({
      with: { startButtons: icons.slice(0, atStart), endButtons: icons.slice(atStart), room, ...more },
    })
    /** Where the middle of each Button stands: one that is pressed gets smaller. */
    const places = async (page: Page) =>
      (await Promise.all(names.map((name) => boxOf(page, `button/${name}`)))).map(
        ({ left, right }) => Math.round(left + right) / 2,
      )
    const showsInput = (page: Page) =>
      part(page, "frame").evaluate((frame) => (frame as HTMLElement).dataset["showsInput"] !== undefined)
    const isInButtons = (page: Page) =>
      page.evaluate(() => document.activeElement?.closest("[data-buttons]") !== null)

    /** The Buttons of which all can be seen now. */
    async function seen(page: Page) {
      const frame = await boxOf(page, "frame")
      const all = await Promise.all(names.map((name) => boxOf(page, `button/${name}`)))
      return names.filter((_, at) => all[at]!.left >= frame.left && all[at]!.right <= frame.right)
    }
    async function tabTo(page: Page, name: string) {
      await part(page, "other").focus()
      for (let step = 0; step < 8 && !(await isFocused(page, name)); step++) await page.keyboard.press("Tab")
      expect(await isFocused(page, name), name).toBe(true)
      await settle(page)
    }

    // Where the focus is when the press begins, so that the row does not stand at its start.
    const befores: [what: string, atStart: number, room: string, go: (page: Page) => Promise<void>][] = [
      ["the Input behind six Buttons", 6, "120px", (page) => tabTo(page, "control")],
      ["the Input behind six Buttons, in more room", 6, "208px", (page) => tabTo(page, "control")],
      ["the Input between three and three", 3, "100px", (page) => tabTo(page, "control")],
      ["the last Button at the start", 6, "120px", (page) => tabTo(page, "button/Six")],
      ["the last Button at the end", 0, "120px", (page) => tabTo(page, "button/Six")],
      ["the first Button at the end", 3, "120px", (page) => tabTo(page, "button/Four")],
      [
        "nothing, after the last Button had it",
        6,
        "120px",
        async (page) => {
          await tabTo(page, "button/Six")
          await part(page, "other").focus()
          await settle(page)
        },
      ],
    ]
    for (const dir of ["ltr", "rtl"] as const)
      for (const [what, atStart, room, go] of befores) {
        const given = inRow(atStart, room, { dir })

        test(`a mouse presses what it is on, and moves nothing before that, ${dir}: ${what}`, async ({
          open,
        }) => {
          for (const at of [0, -1])
            await open(GROUP, given, async (page) => {
              await go(page)
              const name = (await seen(page)).at(at)!
              const row = await places(page)
              await mouseTo(page, await middleOf(page, `button/${name}`))
              await page.mouse.down()
              await draw(page)
              expect(await places(page), `${name} is held`).toEqual(row)
              await page.mouse.up()
              expect(await places(page), `${name} is lifted`).toEqual(row)
              await draw(page)
              expect(await pressed(page)).toEqual([name])
              // A browser that leaves the focus with nobody lets the row go back, but only now.
              if (await isInButtons(page)) expect(await places(page)).toEqual(row)
              expect(await isAtRest(page)).toBe(true)
            })
        })

        test(`a finger presses what it is on, ${dir}: ${what}`, async ({ open }) => {
          await open(GROUP, { ...given, user: FINGER }, async (page) => {
            await go(page)
            const name = (await seen(page)).at(0)!
            const { x, y } = await middleOf(page, `button/${name}`)
            await page.touchscreen.tap(x, y)
            await expect.poll(() => pressed(page)).toEqual([name])
          })
        })
      }

    test("a finger that rests on a Button moves nothing before it is lifted", async ({
      open,
      browserName,
    }) => {
      test.skip(browserName !== "chromium", "Only Chromium lets a test hold a finger down.")
      await open(GROUP, { ...inRow(6, "120px"), user: FINGER }, async (page) => {
        await tabTo(page, "control")
        const row = await places(page)
        const name = (await seen(page)).at(0)!
        const touch = await finger(page)
        await touch.down(await middleOf(page, `button/${name}`))
        await part(page, "other").focus()
        await wait(page, 300)
        expect(await places(page)).toEqual(row)
        await touch.up()
        await expect.poll(() => pressed(page)).toEqual([name])
      })
    })

    test("a press that ends elsewhere presses nothing, and the row goes where it belongs after it", async ({
      open,
    }) => {
      for (const cancel of [false, true])
        await open(GROUP, inRow(6, "120px"), async (page) => {
          const rest = await places(page)
          await tabTo(page, "control")
          const row = await places(page)
          await page.evaluate(() =>
            window.addEventListener("pointerdown", ({ pointerId }) => Object.assign(window, { pointerId }), {
              capture: true,
            }),
          )
          const frame = await boxOf(page, "frame")
          await mouseTo(page, await middleOf(page, `button/${(await seen(page)).at(-1)}`))
          await page.mouse.down()
          // The application takes the focus out of the group meanwhile.
          await part(page, "other").focus()
          await draw(page)
          await mouseTo(page, { x: frame.right + 40, y: frame.bottom + 40 })
          expect(await places(page)).toEqual(row)
          expect(await showsInput(page), "the Input has lost the focus").toBe(false)
          if (cancel)
            await page.evaluate(() => {
              const { pointerId } = window as never as { pointerId: number }
              window.dispatchEvent(new PointerEvent("pointercancel", { pointerId }))
            })
          else await page.mouse.up()
          await draw(page)
          expect(await places(page)).toEqual(rest)
          if (cancel) await page.mouse.up()
          await draw(page)
          expect(await pressed(page)).toEqual([])
          expect(await places(page)).toEqual(rest)
        })
    })

    test("the right button of a mouse does not move the row either", async ({ open }) => {
      await open(GROUP, inRow(6, "120px"), async (page) => {
        await tabTo(page, "control")
        const row = await places(page)
        await page.evaluate(() => addEventListener("contextmenu", (event) => event.preventDefault()))
        await mouseTo(page, await middleOf(page, `button/${(await seen(page)).at(0)}`))
        await page.mouse.down({ button: "right" })
        await draw(page)
        expect(await places(page)).toEqual(row)
        await page.mouse.up({ button: "right" })
        await draw(page)
        expect(await pressed(page)).toEqual([])
      })
    })

    test("a Button of which only a piece can be seen stands still under a press", async ({ open }) => {
      for (const room of ["90px", "110px", "130px", "150px"])
        await open(GROUP, inRow(6, room), async (page) => {
          await tabTo(page, "control")
          const row = await places(page)
          const frame = await boxOf(page, "frame")
          const all = await Promise.all(names.map((name) => boxOf(page, `button/${name}`)))
          const at = all.findIndex(({ left, right }) => left < frame.left && right > frame.left + 3)
          if (at < 0) return
          await mouseTo(page, { x: (frame.left + all[at]!.right) / 2, y: frame.top + frame.height / 2 })
          await page.mouse.down()
          await draw(page)
          expect(await places(page), room).toEqual(row)
          await page.mouse.up()
          await draw(page)
          expect(await pressed(page), room).toEqual([names[at]])
        })
    })

    test("a press on the Input moves the row only after it", async ({ open }) => {
      await open(GROUP, inRow(3, "130px"), async (page) => {
        await tabTo(page, "button/Four")
        const row = await places(page)
        const [frame, own] = [await boxOf(page, "frame"), await boxOf(page, "control")]
        expect(own.left > frame.left && own.right < frame.right).toBe(true)
        await mouseTo(page, await middleOf(page, "control"))
        await page.mouse.down()
        await draw(page)
        expect(await isFocused(page)).toBe(true)
        expect(await places(page)).toEqual(row)
        await page.mouse.up()
        await settle(page)
        const [room, now] = [await boxOf(page, "frame"), await boxOf(page, "control")]
        expect(now.left >= room.left && now.right <= room.right).toBe(true)
      })
    })

    // Each ends that the Input has the focus and is out of sight. Not every browser tells of it.
    const ends: [what: string, change: (page: Page) => Promise<unknown>, own?: Record<string, unknown>][] = [
      ["another Input takes its place", (page) => set(page, { which: 2 })],
      ["its fieldset is disabled", (page) => set(page, { fieldsetDisabled: true })],
      ["it is disabled", (page) => set(page, { own: { disabled: true } })],
      ["it is taken out of the page", (page) => part(page, "control").evaluate((it) => it.remove())],
      [
        "it is put in again",
        (page) => part(page, "control").evaluate((it) => it.parentElement!.append(it)),
        { wrapped: true },
      ],
      [
        "the group is put in elsewhere",
        (page) =>
          part(page, "room").evaluate((it) =>
            it.parentElement!.insertBefore(it, it.parentElement!.firstChild),
          ),
      ],
      ["something else gets the focus", (page) => part(page, "other").focus()],
      ["there is room for it", (page) => set(page, { room: "500px" })],
      ["the Buttons go", (page) => set(page, { startButtons: icons.slice(0, 1) })],
    ]
    for (const [what, change, own = {}] of ends)
      test(`the row is back when ${what}`, async ({ open }) => {
        await open(GROUP, inRow(6, "120px", own), async (page) => {
          const { left } = await boxOf(page, "button/One")
          const { left: edge } = await boxOf(page, "frame")
          await part(page, "control").focus()
          await settle(page)
          expect(await showsInput(page)).toBe(true)
          expect((await boxOf(page, "button/One")).left).toBeLessThan(left - 50)
          await change(page)
          await settle(page)
          await expect.poll(() => showsInput(page)).toBe(false)
          expect((await boxOf(page, "button/One")).left - (await boxOf(page, "frame")).left).toBe(left - edge)
          expect(await isAtRest(page)).toBe(true)
        })
      })

    // As a dialog of the application does when it closes. The row went to its start when the Button lost the focus.
    for (const by of ["a script", "a press elsewhere"])
      test(`shows a Button that gets the focus back out of sight, by ${by}`, async ({ open }) => {
        await open(GROUP, inRow(6, "120px"), async (page) => {
          const rest = await places(page)
          await tabTo(page, "button/Six")
          await press(page, await middleOf(page, "button/Five"))
          expect(await isFocused(page, "button/Five")).toBe(true)
          await part(page, "other").focus()
          await draw(page)
          expect(await places(page)).toEqual(rest)

          const back = (isByPress: boolean) =>
            page.evaluate((isByPress) => {
              const [other, five] = ["other", "button/Five"].map((name) =>
                document.querySelector<HTMLElement>(`[data-part="${name}"]`)!,
              )
              const give = () => five!.focus({ preventScroll: true })
              if (isByPress) other!.addEventListener("click", give)
              else give()
            }, isByPress)
          await back(by === "a press elsewhere")
          if (by === "a press elsewhere") await press(page, await middleOf(page, "other"))
          await draw(page)
          expect(await isFocused(page, "button/Five")).toBe(true)
          expect(await seen(page)).toContain("Five")
          expect(await isAtRest(page)).toBe(true)
        })
      })

    test("the row is back when the Button with the focus is taken away, and stands still for the next press", async ({
      open,
    }) => {
      await open(GROUP, inRow(6, "120px"), async (page) => {
        const rest = await places(page)
        await tabTo(page, "button/Six")
        await set(page, { startButtons: icons.slice(0, 5) })
        await settle(page)
        const { x, y } = await middleOf(page, "button/One")
        expect(x).toBe(rest[0])
        await press(page, { x, y })
        expect(await pressed(page)).toEqual(["One"])
        expect((await middleOf(page, "button/One")).x).toBe(x)
      })
    })
  })

  test("lets a Button be pressed of which only a piece can be seen", async ({ open }) => {
    const endButtons = ["Save it", "Replace it"].map((label) => ({ label, icon: "copy" }))
    await open(GROUP, { with: { endButtons, room: "140px" }, textScale: 2 }, async (page) => {
      const [frame, last] = [await boxOf(page, "frame"), await boxOf(page, "button/Replace it")]
      expect(last.left).toBeLessThan(frame.right - 8)
      expect(last.right).toBeGreaterThan(frame.right + 8)
      // The row stands still for a press: here it would take the Button away from under it.
      await press(page, { x: frame.right - 2, y: last.top + last.height / 2 })
      expect(await pressed(page)).toEqual(["Replace it"])
    })
  })

  test("ends at the frame where not even the icons of the Buttons fit", async ({ open }) => {
    const button = (label: string) => ({ label, size: "iconSm", icon: "copy" })
    const endButtons = ["One", "Two", "Three", "Four"].map(button)
    for (const room of ["60px", "100px", "140px"])
      await open(GROUP, { with: { ...BOTH, endButtons, room } }, async (page) => {
        const frame = await boxOf(page, "frame")
        expect(frame.width).toBe(parseFloat(room))
        const y = frame.top + frame.height / 2
        const beyond = await page.evaluate(
          ([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-part="frame"]') ?? null,
          [frame.right + 4, y],
        )
        expect(beyond).toBe(null)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      })
  })
})

test("the Input has a text of 16 on a line of 24 for a finger, in a frame that is as high as ever", async ({
  open,
}) => {
  await open(GROUP, { with: { ...BOTH, endButtons: [RESET] }, user: FINGER }, async (page) => {
    expect(await styleOf(page, "control", "font-size", "line-height")).toEqual(["16px", "24px"])
    expect(await styleOf(page, "startText", "font-size")).toEqual(["14px"])
    expect((await boxOf(page, "frame")).height).toBe(40)
  })
})
