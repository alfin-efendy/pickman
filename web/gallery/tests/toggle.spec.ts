// What a case of Toggle cannot say: its sizes and colours. What it shares with every control stands in
// controls.spec.ts, and what a Field gives it in field-scope.spec.ts.

import {
  boxOf,
  colorOf,
  expect,
  middleOf,
  mouseTo,
  set,
  settle,
  styleOf,
  test,
  wait,
} from "./controls/controls"

test("a Toggle has the heights of a Button, and is a square with only its icon", async ({ open }) => {
  for (const [size, height, icon] of [
    ["sm", 32, 14],
    ["md", 40, 16],
    ["lg", 48, 16],
  ] as const) {
    await open("Toggle", { with: { label: "Bold", icon: "pencil", size } }, async (page) => {
      expect((await boxOf(page, "control")).height).toBe(height)
      expect(await boxOf(page, "icon")).toMatchObject({ width: icon, height: icon })
    })
    for (const textScale of [1, 2])
      await open(
        "Toggle",
        { with: { label: "Bold", icon: "pencil", size, labelHidden: true }, textScale },
        async (page) => {
          const { width, height: high } = await boxOf(page, "control")
          expect([width, high]).toEqual([height * textScale, height * textScale])
          expect(await middleOf(page, "icon")).toEqual(await middleOf(page, "control"))
          expect((await boxOf(page, "icon")).width).toBe(16 * textScale)
        },
      )
  }
})

test("the fill, the line and the text of a Toggle fade to their new colours in 160 ms", async ({ open }) => {
  await open("Toggle", { with: { label: "Bold", icon: "pencil", variant: "outline" } }, async (page) => {
    const look = async () => [
      ...(await styleOf(page, "control", "background-color", "box-shadow")),
      ...(await styleOf(page, "label", "color")),
      ...(await styleOf(page, "icon", "color")),
    ]
    const off = await look()
    await set(page, { pressed: true })
    expect(await look()).toEqual(off)
    await wait(page, 80)
    const half = await look()
    await wait(page, 80)
    const on = await look()
    expect(on[0]).toBe(await colorOf(page, "primary-fill"))
    expect(on.slice(2)).toEqual([await colorOf(page, "primary-on"), await colorOf(page, "primary-on")])
    for (const [index, value] of half.entries()) expect([off[index], on[index]]).not.toContain(value)
  })
})

test("a Toggle that is on has the hover and the pressed fill of a primary Button", async ({ open }) => {
  await open("Toggle", { with: { label: "Bold", pressed: true } }, async (page) => {
    await mouseTo(page, await middleOf(page, "control"))
    await settle(page)
    expect(await styleOf(page, "control", "background-color")).toEqual([await colorOf(page, "primary-hover")])
    await page.mouse.down()
    await settle(page)
    expect(await styleOf(page, "control", "background-color", "scale")).toEqual([
      await colorOf(page, "primary-pressed"),
      "0.97",
    ])
    await page.mouse.up()
  })
})
