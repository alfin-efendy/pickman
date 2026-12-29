import { describe, expect, test } from "bun:test"

import { branches } from "./value"
import { COMPONENTS } from "./names"

describe("the names of wave 1", () => {
  test("are the 26 of R18, in the order of the names", () => {
    expect(COMPONENTS.map((component) => component.title)).toEqual([
      "Alert Dialog",
      "Badge",
      "Button",
      "Card",
      "Checkbox",
      "Combobox",
      "Dialog",
      "Dropdown Menu",
      "Field",
      "Input",
      "Input Group",
      "Item",
      "Label",
      "Popover",
      "Radio Group",
      "Select",
      "Separator",
      "Spinner",
      "Switch",
      "Tabs",
      "Textarea",
      "Toast",
      "Toggle",
      "Toggle Group",
      "Tooltip",
      "Typography",
    ])
  })

  test("each has the name of its contract and the name of its file", () => {
    const menu = COMPONENTS.find((component) => component.title === "Dropdown Menu")
    expect(menu).toMatchObject({ name: "DropdownMenu", file: "dropdown-menu" })
    expect(COMPONENTS.find((component) => component.title === "Card")).toMatchObject({
      name: "Card",
      file: "card",
    })
  })

  test("only Toast is called by the application and not placed", () => {
    expect(COMPONENTS.filter((component) => component.called).map((component) => component.name)).toEqual([
      "Toast",
    ])
  })
})

describe("the branches of a value", () => {
  test("a value without a map is one branch without an axis", () => {
    expect(branches(4)).toEqual([{ axes: [], end: 4 }])
    expect(branches("none")).toEqual([{ axes: [], end: "none" }])
    expect(branches(false)).toEqual([{ axes: [], end: false }])
  })

  test("lists the axes with their entries and what stands at the end, in the order of the file", () => {
    expect(
      branches<string | number>({
        size: { sm: { device: { pointer: "{control.pointer.sm}", touch: "{control.touch.sm}" } }, icon: 0 },
      }),
    ).toEqual([
      {
        axes: [
          { axis: "size", entry: "sm" },
          { axis: "device", entry: "pointer" },
        ],
        end: "{control.pointer.sm}",
      },
      {
        axes: [
          { axis: "size", entry: "sm" },
          { axis: "device", entry: "touch" },
        ],
        end: "{control.touch.sm}",
      },
      { axes: [{ axis: "size", entry: "icon" }], end: 0 },
    ])
  })
})
