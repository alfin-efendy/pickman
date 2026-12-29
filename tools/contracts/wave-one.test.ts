// What the contracts of tickets 31 to 37 hold, beside components.md. The values themselves are read
// by a person: here stands what a reader misses easily, and what several contracts have in common.

import { describe, expect, test } from "bun:test"

import { readDesign } from "./read"
import type { Case, Contract, Example, Motion, Value } from "./types"
import { branches } from "./value"

const design = readDesign()
const contract = (name: string): Contract => {
  const found = design.contracts.find((one) => one.name === name)
  if (!found) throw new Error(`no contract ${name}: ${JSON.stringify(design.refusals)}`)
  return found
}
const examples = (name: string) => design.galleries.get(name)?.examples ?? []

/** The ends of a value in the branches that hold these entries, and any entry of the other axes. */
const at = (value: Value | undefined, held: { [axis: string]: string }) =>
  value === undefined
    ? []
    : branches(value)
        .filter(({ axes }) => axes.every(({ axis, entry }) => (held[axis] ?? entry) === entry))
        .map(({ end }) => end)

/** Where a movement through values stands at a share of its progress. */
function valueAt({ values, at = [0, 1] }: Motion, progress: number): number {
  const next = Math.max(
    1,
    at.findIndex((share) => share >= progress),
  )
  const [before, after] = [at[next - 1]!, at[next]!]
  return values![next - 1]! + ((values![next]! - values![next - 1]!) * (progress - before)) / (after - before)
}

const movement = (name: string, what: string, when: string): Motion => {
  const found = (contract(name).motion ?? []).filter((one) => one.what === what && one.when === when)
  expect({ what, when, found: found.length }).toEqual({ what, when, found: 1 })
  return found[0]!
}

describe("a disabled control", () => {
  // One part around everything that is dimmed, and one for a disabled entry of the control.
  const DIMMED = {
    Toggle: ["control"],
    ToggleGroup: ["list", "item"],
    Tabs: ["tab"],
    Checkbox: ["row"],
    RadioGroup: ["list", "item"],
    Input: ["control"],
    Textarea: ["control"],
    InputGroup: ["frame"],
    Field: ["root"],
    Select: ["trigger"],
    Combobox: ["trigger"],
  }
  for (const [name, dimmed] of Object.entries(DIMMED))
    test(`${name} is dimmed once, on ${dimmed.join(" and ")}`, () => {
      const parts = Object.entries(contract(name).parts).filter(([, { opacity }]) =>
        at(opacity, { state: "disabled" }).includes("{opacity.disabled}"),
      )
      expect(parts.map(([part]) => part)).toEqual(dimmed)
    })
})

describe("the pill of Toggle Group and Tabs", () => {
  for (const [name, entry] of [
    ["ToggleGroup", "item"],
    ["Tabs", "tab"],
  ] as const)
    test(`${name}: only the pill has the fill, and the text on it is a part of its own`, () => {
      const { parts } = contract(name)
      expect(parts[entry]!.fill).toBeUndefined()
      expect(at(parts["pill"]!.fill, {})).toEqual(["{color.primary.fill}"])
      expect(parts["chosenText"]).toMatchObject({ on: "pill" })
      expect(at(parts["chosenText"]!.color, {})).toEqual(["{color.primary.on}"])
    })

  test("an entry shows the focus line", () => {
    for (const [name, entry] of [
      ["ToggleGroup", "item"],
      ["Tabs", "tab"],
    ] as const)
      expect(contract(name).parts[entry]).toMatchObject({
        ring: { state: { focus: "{color.ring}" } },
        ringWidth: 2,
        ringGap: 2,
      })
  })

  test("the line of Tabs lies along the lower edge only, so it is no line around the list", () => {
    const { list, listLine, mark } = contract("Tabs").parts
    expect(list!.line).toBeUndefined()
    expect(at(listLine!.fill, { variant: "line" })).toEqual(["{color.border}"])
    expect(at(listLine!.height, { variant: "line" })).toEqual([1])
    expect(at(mark!.fill, { variant: "line" })).toEqual(["{color.primary.outline}"])
  })
})

describe("title and description", () => {
  test("stand 2 apart in one part that holds both", () => {
    for (const name of ["Card", "Item", "Checkbox", "RadioGroup"])
      expect({ name, gap: contract(name).parts["texts"]?.gap }).toEqual({ name, gap: "{space.s2}" })
  })
  test("stand 4 apart in a Dialog", () => {
    for (const name of ["Dialog", "AlertDialog"])
      expect(contract(name).parts["texts"]?.gap).toBe("{space.s4}")
  })
})

describe("the frame of an Input", () => {
  const FRAMES = {
    Input: "control",
    Textarea: "control",
    InputGroup: "frame",
    Select: "trigger",
    Combobox: "trigger",
  }
  for (const [name, frame] of Object.entries(FRAMES))
    test(`${name}: with an error and the focus the line is 2 wide in red, and it moves sideways once`, () => {
      const part = contract(name).parts[frame]!
      // An error that named a width would win over the focus.
      expect(part.lineWidth).toEqual({ state: { rest: 1, focus: 2 } })
      expect(at(part.line, { state: "error" })).toContain("{color.destructive.outline}")
      expect(part.ring).toEqual({ state: { error: "{color.destructive.tintHover}" } })
      const [shake] = (contract(name).motion ?? []).filter(({ what }) => what === `${frame}.x`)
      expect(shake).toMatchObject({ values: [0, -6, 6, -4, 4, -2, 0], duration: 450, curve: "linear" })
      expect(contract(name).numbers?.["ownWidth"]?.value).toBe(208)
    })
})

describe("the list of Select and Combobox", () => {
  for (const name of ["Select", "Combobox"]) {
    test(`${name} opens with the progress of unroll`, () => {
      expect(movement(name, "list.height", "it opens")).toMatchObject({
        from: 8,
        spring: "{motion.spring.unroll}",
      })
      const of = (what: string) =>
        [0, 0.12, 0.2, 0.4, 1].map((progress) =>
          Number(valueAt(movement(name, what, "it opens"), progress).toFixed(3)),
        )
      expect(of("list.opacity")).toEqual([0, 1, 1, 1, 1])
      expect(of("list.y")).toEqual([-8, -8, -8, -8, 0])
      expect(of("list.radius")).toEqual([0, 0, 0, 0, 16])
      expect(of("trigger.radius")).toEqual([20, 8, 0, 0, 20])
      expect(of("chevron.turn")).toEqual([0, 21.6, 36, 72, 180])
    })

    test(`${name} closes the same way back, in d160 on out`, () => {
      expect(movement(name, "list.height", "it closes")).toMatchObject({
        to: 8,
        duration: "{motion.duration.d160}",
        curve: "{motion.curve.out}",
      })
      for (const what of ["list.opacity", "list.y", "list.radius", "trigger.radius", "chevron.turn"])
        for (const progress of [0, 0.12, 0.2, 0.4, 0.5, 1])
          expect(valueAt(movement(name, what, "it closes"), 1 - progress)).toBeCloseTo(
            valueAt(movement(name, what, "it opens"), progress),
            6,
          )
    })
  }
})

describe("the row of a Dropdown Menu", () => {
  test("has its text, its colour, its icon and its role by the kind of entry", () => {
    const { parts, access } = contract("DropdownMenu")
    const kinds = (value: Value | undefined) =>
      branches(value!).map(({ axes, end }) => [axes.map(({ entry }) => entry).join(" "), end])
    expect(kinds(parts["row"]!.text)).toEqual([
      ["action", "{text.body}"],
      ["check", "{text.body}"],
      ["radio", "{text.body}"],
      ["submenu", "{text.body}"],
      ["groupLabel", "{text.captionStrong}"],
    ])
    expect(kinds(parts["row"]!.color)).toEqual([
      ["action true", "{color.destructive.text}"],
      ["action false", "{color.foreground}"],
      ["check", "{color.foreground}"],
      ["radio", "{color.foreground}"],
      ["submenu", "{color.foreground}"],
      ["groupLabel", "{color.mutedForeground}"],
    ])
    expect(kinds(parts["icon"]!.color)).toEqual([
      ["action true", "{color.destructive.text}"],
      ["action false", "{color.mutedForeground}"],
      ["submenu", "{color.mutedForeground}"],
    ])
    expect(branches(access.parts!["row"]!.role).map(({ axes, end }) => [axes[0]!.entry, end])).toEqual([
      ["action", "menuitem"],
      ["check", "menuitemcheckbox"],
      ["radio", "menuitemradio"],
      ["submenu", "menuitem"],
      ["groupLabel", "none"],
      ["separator", "separator"],
    ])
  })
})

describe("the cases that components.md and the tickets ask for", () => {
  const events = (one: Case) => JSON.stringify(one.expect.events ?? null)
  const keys = (one: Case) => one.do.flatMap(({ key }) => key ?? [])
  const trees = (one: Case) => [one.expect.access ?? {}, ...Object.values(one.expect.accessOf ?? {})]

  const ASKED: [component: string, what: string, holds: (one: Case) => boolean][] = [
    [
      "ToggleGroup",
      "Tab into a group without a choice fires nothing, and Space chooses the first item",
      (one) => keys(one).join() === "Tab,Space" && events(one) === '[["onValueChange","system"]]',
    ],
    [
      "ToggleGroup",
      "Space adds an item to the list, in the order of the items",
      (one) => events(one) === '[["onValueChange",["bold","italic"]]]',
    ],
    [
      "Tabs",
      "a disabled tab takes no press and is announced as disabled",
      (one) => "press" in (one.do[0] ?? {}) && trees(one).some((tree) => tree.disabled === true),
    ],
    [
      "Checkbox",
      "a description and invalid are both announced",
      (one) => trees(one).some((tree) => tree.description !== undefined && tree.invalid === true),
    ],
    [
      "RadioGroup",
      "ArrowRight goes to the next item",
      (one) => keys(one).join() === "ArrowRight" && events(one) === '[["onValueChange","balanced"]]',
    ],
    [
      "RadioGroup",
      "ArrowLeft goes to the item before",
      (one) => keys(one).join() === "ArrowLeft" && events(one) === '[["onValueChange","quick"]]',
    ],
    ["RadioGroup", "Enter fires nothing", (one) => keys(one).includes("Enter") && events(one) === "[]"],
    [
      "Item",
      "in Flutter the actions stand below the text at 1200",
      (one) =>
        one.window?.width === 1200 &&
        one.only?.join() === "flutter" &&
        one.expect.place?.[0]?.[1] === "below",
    ],
    [
      "Input",
      "Enter fires nothing with readOnly",
      (one) => keys(one).includes("Enter") && events(one) === "[]",
    ],
    [
      "Textarea",
      "a third line makes it 20 higher",
      (one) => one.expect.size?.["control"]?.height === 64 + 20 && keys(one).length === 2,
    ],
    [
      "Textarea",
      "the ninth line does not",
      (one) => one.expect.size?.["control"]?.height === 24 + 8 * 20 && keys(one).length === 8,
    ],
    [
      "InputGroup",
      "both texts and the description of the Field are announced",
      (one) => trees(one).some((tree) => tree.description === "$ per day Sessions stop at this amount."),
    ],
    [
      "InputGroup",
      "the text, the icon and the Buttons stand in this order",
      (one) => one.expect.place?.length === 2,
    ],
    [
      "InputGroup",
      "a disabled Input disables the Buttons too",
      (one) => trees(one).filter((tree) => tree.disabled === true).length === 2,
    ],
    ["Field", "required is announced", (one) => trees(one).some((tree) => tree.required === true)],
    [
      "Field",
      "a press on the label puts the caret into the Input",
      (one) => one.do[0]?.press === "label" && one.expect.focus === "input.control",
    ],
    [
      "Dialog",
      "the title is a heading of level 2",
      (one) => trees(one).some((tree) => tree.role === "heading" && tree.level === 2),
    ],
    [
      "Popover",
      "a press outside closes it",
      (one) => one.do.some(({ press }) => press === "outside.control"),
    ],
    [
      "DropdownMenu",
      "the event of a radio row carries that row",
      (one) => events(one).includes('"row/compact.onValueChange"'),
    ],
  ]
  for (const [name, what, holds] of ASKED)
    test(`${name}: ${what}`, () => expect(contract(name).cases.filter(holds).length).toBeGreaterThan(0))
})

describe("the examples", () => {
  test("have a fixture where the component needs a content", () => {
    const without = design.contracts.flatMap(({ name, options, cases }) => {
      const needs = Object.values(options).some(
        ({ type, required }) => type === "content" && required === true,
      )
      return needs ? [...examples(name), ...cases].filter(({ fixture }) => !fixture).map(() => name) : []
    })
    expect(without).toEqual([])
  })

  test("show what their name says", () => {
    const fixtureOf = (name: string, example: string) =>
      examples(name).find((one) => one.name === example)?.fixture
    expect(fixtureOf("Card", "with-footer")).toBe("with-footer")
    expect(fixtureOf("Card", "with-action")).toBe("with-action")
    for (const orientation of ["horizontal", "vertical", "responsive"])
      expect(fixtureOf("Item", orientation)).toBe("with-media-and-actions")
    expect(fixtureOf("Separator", "vertical")).toBe("in-a-row")
    expect(examples("Tabs").every(({ fixture }) => fixture === "settings")).toBe(true)
    expect(examples("Toast").every(({ fixture }) => fixture === "toaster")).toBe(true)
  })

  test("show a long text, or a list that is longer than its place", () => {
    const longest = (value: unknown): number =>
      typeof value === "string"
        ? value.length
        : typeof value === "object" && value !== null
          ? Math.max(0, ...Object.values(value).map(longest))
          : 0
    // A Separator has no text. That of a Label stays short, because it is the name of a control.
    const isLong = ({ name, with: options }: Example) =>
      name === "long-list" || (name === "long-text" && longest(options) >= 25)
    const without = design.contracts
      .map(({ name }) => name)
      .filter((name) => !["Spinner", "Switch", "Separator", "Label"].includes(name))
      .filter((name) => !examples(name).some(isLong))
    expect(without).toEqual([])
  })
})

test("differences say what the tickets ask for", () => {
  for (const name of ["ToggleGroup", "Tabs"])
    expect(contract(name).differences?.egui?.join(" ")).toContain("at a straight line")
  for (const name of ["Card", "Item", "Typography"])
    expect(contract(name).differences?.flutter?.join(" ")).toContain("cannot be selected")
  for (const name of ["Input", "Textarea"])
    expect(contract(name).differences?.flutter?.join(" ")).toContain('"Paste" with an empty clipboard')
})
