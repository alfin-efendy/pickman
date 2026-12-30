// What the contracts of tickets 31 to 37 hold, beside components.md. The values themselves are read
// by a person: here stands what a reader misses easily, and what several contracts have in common.
//
// A check that could pass on a wrong contract is a function of its own. It is tried here on copies with
// one fault in them too, and has to fail on each.

import { describe, expect, test } from "bun:test"

import { COMPONENTS } from "./names"
import { readDesign } from "./read"
import type { Case, Contract, Example, Motion, Value } from "./types"
import { branches, mapOf } from "./value"

const design = readDesign()
const contract = (name: string): Contract => {
  const found = design.contracts.find((one) => one.name === name)
  if (!found) throw new Error(`no contract ${name}: ${JSON.stringify(design.refusals)}`)
  return found
}
const examples = (name: string) => design.galleries.get(name)?.examples ?? []

/** Every contract that tickets 31 to 37 wrote. */
const WRITTEN = design.contracts.filter(({ name }) => !["Button", "Switch", "Spinner"].includes(name))

/** A copy with one thing changed in it. */
function changed<T>(one: T, change: (copy: T) => unknown): T {
  const copy = structuredClone(one)
  change(copy)
  return copy
}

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

function movement({ motion = [] }: Contract, what: string, when: string): Motion {
  const found = motion.filter((one) => one.what === what && one.when === when)
  expect({ what, when, found: found.length }).toEqual({ what, when, found: 1 })
  return found[0]!
}

const FOCUS_LINE = { ring: { state: { focus: "{color.ring}" } }, ringWidth: 2, ringGap: 2 }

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
    Select: ["trigger", "row"],
    Combobox: ["trigger", "row"],
    DropdownMenu: ["row"],
  }
  for (const [name, dimmed] of Object.entries(DIMMED))
    test(`${name} is dimmed once, on ${dimmed.join(" and ")}`, () => {
      const parts = Object.entries(contract(name).parts).filter(([, { opacity }]) =>
        at(opacity, { state: "disabled" }).includes("{opacity.disabled}"),
      )
      expect(parts.map(([part]) => part)).toEqual(dimmed)
    })

  for (const name of ["Select", "Combobox", "DropdownMenu"])
    test(`${name}: a row keeps its own opacity, also at the end of its entrance`, () => {
      const one = contract(name)
      expect(one.parts["row"]!.opacity).toEqual({ state: { rest: 1, disabled: "{opacity.disabled}" } })
      if (name === "DropdownMenu") return // The panel fades, not the rows.
      // Without `to` the movement ends at the natural value, which depends on the row.
      expect(movement(one, "row.opacity", "it opens")).toEqual({
        what: "row.opacity",
        when: "it opens",
        only: ["web", "egui"],
        from: 0,
        duration: "{motion.duration.d120}",
        curve: "{motion.curve.out}",
      })
    })

  test("each kind of row of a Dropdown Menu that can be disabled is dimmed", () => {
    const { opacity } = contract("DropdownMenu").parts["row"]!
    for (const entry of ["action", "check", "radio", "submenu"])
      expect({ entry, opacity: at(opacity, { entry, state: "disabled" }) }).toEqual({
        entry,
        opacity: ["{opacity.disabled}"],
      })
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

  test("the line of Tabs lies along the lower edge only, so it is no line around the list", () => {
    const { list, listLine, mark } = contract("Tabs").parts
    expect(list!.line).toBeUndefined()
    expect(at(listLine!.fill, { variant: "line" })).toEqual(["{color.border}"])
    expect(at(listLine!.height, { variant: "line" })).toEqual([1])
    expect(at(mark!.fill, { variant: "line" })).toEqual(["{color.primary.outline}"])
  })
})

test("the panel of Tabs stands 24 below the list, and 16 in a narrow window and in Flutter", () => {
  const { gap } = contract("Tabs").parts["root"] ?? {}
  expect(at(gap, { device: "pointer", window: "wide" })).toEqual(["{space.s24}"])
  expect(at(gap, { device: "pointer", window: "compact" })).toEqual(["{space.s16}"])
  expect(at(gap, { device: "touch" })).toEqual(["{space.s16}"])
})

test("every line has its width in the contract", () => {
  const without = design.contracts.flatMap(({ name, parts }) =>
    Object.entries(parts)
      .filter(([, { line, lineWidth }]) => line !== undefined && lineWidth === undefined)
      .map(([part]) => `${name}: ${part}`),
  )
  expect(without).toEqual([])
  expect(contract("Popover").parts["panel"]!.lineWidth).toBe(1)
})

describe("a text field", () => {
  for (const name of ["Input", "Textarea"]) {
    test(`${name}: the caret is 1 wide, and a browser draws its own`, () => {
      expect(contract(name).parts["caret"]!.width).toBe(1)
      expect(contract(name).differences?.["web"]?.join(" ")).toContain("A browser draws its own caret")
    })
    test(`${name}: the press area is at least 24 with a pointer and 48 with a finger`, () => {
      const { press } = contract(name).access
      expect(at(press, { device: "pointer" })).toEqual([24])
      expect(at(press, { device: "touch" })).toEqual([48])
    })
  }
})

test("what takes the focus from the keyboard shows the focus line", () => {
  for (const [name, ...parts] of [
    ["Toggle", "control"],
    ["ToggleGroup", "item"],
    ["Tabs", "tab", "panel"],
    ["Checkbox", "square"],
    ["RadioGroup", "ring"],
    ["Toast", "toast", "action"],
  ] as const)
    for (const part of parts) expect(contract(name).parts[part]).toMatchObject(FOCUS_LINE)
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

test("the card of an Alert Dialog is 416 wide with a pointer and in Flutter", () => {
  const { maxWidth } = contract("AlertDialog").parts["card"]!
  for (const device of ["pointer", "touch"]) expect(at(maxWidth, { device })).toEqual([416])
})

describe("the frame of an Input", () => {
  const FRAMES = {
    Input: "control",
    Textarea: "control",
    InputGroup: "frame",
    Select: "trigger",
    Combobox: "trigger",
  }

  /** It moves sideways once, when an error appears, and on nothing else. */
  const shakesOnce = ({ motion = [] }: Contract, frame: string) =>
    expect(motion.filter(({ what }) => what === `${frame}.x`)).toEqual([
      {
        what: `${frame}.x`,
        when: "an error appears, and not when only its text changes",
        values: [0, -6, 6, -4, 4, -2, 0],
        duration: 450,
        curve: "linear",
      },
    ])

  for (const [name, frame] of Object.entries(FRAMES)) {
    test(`${name}: with an error and the focus the line is 2 wide in red, and it moves sideways once`, () => {
      const part = contract(name).parts[frame]!
      // An error that named a width would win over the focus.
      expect(part.lineWidth).toEqual({ state: { rest: 1, focus: 2 } })
      expect(at(part.line, { state: "error" })).toContain("{color.destructive.outline}")
      expect(part.ring).toEqual({ state: { error: "{color.destructive.tintHover}" } })
      shakesOnce(contract(name), frame)
      expect(contract(name).numbers?.["ownWidth"]?.value).toBe(208)
    })

    test(`${name}: a second movement, another moment or another way is found`, () => {
      const shake = ({ motion = [] }: Contract) => motion.find(({ what }) => what === `${frame}.x`)!
      for (const change of [
        (copy: Contract) => copy.motion!.push({ ...shake(copy), when: "the text of the error changes" }),
        (copy: Contract) => (shake(copy).when = "an error appears"),
        (copy: Contract) => shake(copy).values!.reverse(),
      ])
        expect(() => shakesOnce(changed(contract(name), change), frame)).toThrow()
    })
  }
})

describe("the list of Select and Combobox", () => {
  const TRACKS = {
    "list.opacity": [0, 1, 1, 1, 1],
    "list.y": [-8, -8, -8, -8, 0],
    "list.radius": [0, 0, 0, 0, 16],
    "trigger.radius": [20, 8, 0, 0, 20],
    "chevron.turn": [0, 21.6, 36, 72, 180],
  }

  /** The height has the spring, and everything else its progress. */
  const opens = (one: Contract) => {
    expect(movement(one, "list.height", "it opens")).toEqual({
      what: "list.height",
      when: "it opens",
      only: ["web", "egui"],
      from: 8,
      spring: "{motion.spring.unroll}",
    })
    for (const [what, values] of Object.entries(TRACKS)) {
      const track = movement(one, what, "it opens")
      expect(track).toMatchObject({ what, follows: "list.height", only: ["web", "egui"] })
      const found = [0, 0.12, 0.2, 0.4, 1].map((progress) => Number(valueAt(track, progress).toFixed(3)))
      expect({ what, values: found }).toEqual({ what, values })
    }
  }

  const closes = (one: Contract) => {
    expect(movement(one, "list.height", "it closes")).toEqual({
      what: "list.height",
      when: "it closes",
      only: ["web", "egui"],
      to: 8,
      duration: "{motion.duration.d160}",
      curve: "{motion.curve.out}",
    })
    for (const what of Object.keys(TRACKS)) {
      const [there, back] = [movement(one, what, "it opens"), movement(one, what, "it closes")]
      expect(back).toMatchObject({ what, follows: "list.height", only: ["web", "egui"] })
      for (const progress of [0, 0.12, 0.2, 0.4, 0.5, 1])
        expect(valueAt(back, 1 - progress)).toBeCloseTo(valueAt(there, progress), 6)
    }
  }

  for (const name of ["Select", "Combobox"]) {
    test(`${name} opens with the progress of unroll`, () => opens(contract(name)))
    test(`${name} closes the same way back, in d160 on out`, () => closes(contract(name)))

    test(`${name}: the height must reach the whole list and drive both pointer platforms`, () => {
      for (const change of [
        (copy: Contract) => (movement(copy, "list.height", "it opens").to = 8),
        (copy: Contract) => (movement(copy, "list.height", "it closes").from = 8),
        (copy: Contract) => (movement(copy, "list.height", "it opens").only = ["web"]),
        (copy: Contract) => (movement(copy, "trigger.radius", "it closes").only = ["egui"]),
      ]) {
        const wrong = changed(contract(name), change)
        expect(() => {
          opens(wrong)
          closes(wrong)
        }).toThrow()
      }
    })

    test(`${name}: a movement that follows another one than the height is found`, () => {
      for (const what of Object.keys(TRACKS))
        for (const [when, check] of [
          ["it opens", opens],
          ["it closes", closes],
        ] as const) {
          const wrong = changed(contract(name), (copy) => {
            movement(copy, what, when).follows = "highlight.y"
          })
          expect(() => check(wrong)).toThrow()
        }
    })
  }
})

describe("the colours of a part", () => {
  // `variant` or `size` is another component on the page. These change under the hand of the user.
  const CHANGING = ["state", "choice", "pressed"]
  // The focus line is there at once, and a disabled control has its opacity.
  const AT_ONCE = ["focus", "disabled"]

  /** Whether a colour can change while the part stays there. */
  function changes(value: Value | undefined): boolean {
    const map = value === undefined ? undefined : mapOf(value)
    if (!map) return false
    const entries = map.entries.filter(([entry]) => !AT_ONCE.includes(entry))
    const looks = new Set(entries.map(([, inner]) => JSON.stringify(inner)))
    const comesWithAnError = map.axis === "state" && entries.length === 1 && entries[0]![0] === "error"
    return (
      (CHANGING.includes(map.axis) && (looks.size > 1 || comesWithAnError)) ||
      entries.some(([, inner]) => changes(inner))
    )
  }

  test("have a movement wherever they change", () => {
    const without = WRITTEN.flatMap(({ name, parts, motion = [] }) =>
      Object.entries(parts).flatMap(([part, look]) =>
        (["fill", "line", "ring", "color"] as const)
          .filter((property) => changes(look[property]))
          .filter((property) => !motion.some(({ what }) => what === `${part}.${property}`))
          .map((property) => `${name}: ${part}.${property}`),
      ),
    )
    expect(without).toEqual([])
  })

  test("of a Toggle move in d160, its line and its text too", () => {
    for (const what of ["control.fill", "control.line", "label.color"])
      expect(contract("Toggle").motion!.find((one) => one.what === what)).toMatchObject({
        what,
        duration: "{motion.duration.d160}",
        curve: "{motion.curve.standard}",
      })
  })
})

test("a group of entries names every key that components.md gives to it", () => {
  for (const name of ["RadioGroup", "ToggleGroup", "Tabs"]) {
    const keys = (contract(name).keys ?? []).flatMap(({ key }) => key.split(", "))
    expect(keys).toEqual(expect.arrayContaining(["ArrowLeft", "ArrowRight", "Home", "End", "Tab"]))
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

describe("a Badge", () => {
  test("fades both labels while they pass, each with its movement", () => {
    const badge = contract("Badge")
    for (const [when, from, to] of [
      ["the old label leaves", 1, 0],
      ["the new label enters", 0, 1],
    ] as const) {
      const { what: _what, from: _from, to: _to, ...way } = movement(badge, "label.y", when)
      const { reduced: _reduced, ...fades } = movement(badge, "label.opacity", when)
      expect(fades).toEqual({ what: "label.opacity", from, to, ...way })
    }
  })

  test("lets the old label go at once under reduced motion, and the new one fade in", () => {
    const badge = contract("Badge")
    expect(movement(badge, "label.opacity", "the old label leaves").reduced).toBe("jump")
    expect(movement(badge, "label.opacity", "the new label enters").reduced).toBe(undefined)
  })

  test("moves only its colours to another variant", () => {
    const { motion = [] } = contract("Badge")
    const moved = motion.filter(({ when }) => when.includes("variant")).map(({ what }) => what)
    expect(moved).toEqual(["badge.fill", "badge.line", "label.color"])
  })
})

describe("a Toast", () => {
  const { parts, numbers } = contract("Toast")

  test("of several lines has the radius panel and 12 above and below, also without a description", () => {
    expect(parts["severalLines"]).toMatchObject({ radius: "{radius.panel}", paddingY: "{space.s12}" })
    expect(parts["severalLines"]!.about).toContain("a title that wraps")
    // With a description there are always several lines, so both places say the same.
    const { radius, paddingY } = parts["toast"]!
    expect(at(radius, { description: "set" })).toEqual(at(parts["severalLines"]!.radius, {}))
    expect(at(paddingY, { description: "set" })).toEqual(at(parts["severalLines"]!.paddingY, {}))
  })

  test("says when its time starts again, and what is announced", () => {
    expect(numbers!["staysFor"]!.about).toContain("When it comes forward again, it has its whole time again.")
    expect(parts["toast"]!.about).toContain("It announces its title and its description, not its action.")
  })

  test("changes its content at an update as a Badge changes its label", () => {
    const [toast, badge] = [contract("Toast"), contract("Badge")]
    const way = (one: Contract, what: string, when: string) => {
      const { what: _what, when: _when, ...rest } = movement(one, what, when)
      return rest
    }
    for (const property of ["y", "opacity", "blur"]) {
      expect(way(toast, `content.${property}`, "an update takes the old content away")).toEqual(
        way(badge, `label.${property}`, "the old label leaves"),
      )
      expect(way(toast, `content.${property}`, "an update brings the new content")).toEqual(
        way(badge, `label.${property}`, "the new label enters"),
      )
    }
    expect(way(toast, "icon.color", "an update changes the variant")).toEqual(
      way(badge, "label.color", "variant changes"),
    )
    expect(way(toast, "toast.width", "it comes forward, or an update changes its content")).toEqual(
      way(badge, "badge.width", "the label changes"),
    )
  })
})

test("an empty Select shows the words of an empty Combobox", () => {
  const { about: word, ...select } = contract("Select").parts["empty"] ?? {}
  const { about: other, ...combobox } = contract("Combobox").parts["empty"]!
  expect(word).toContain("`noResults`")
  expect(other).toContain("`noResults`")
  expect(select).toEqual(combobox)
})

test("the list of a Select has the focus itself without an option, and shows no line for it", () => {
  const { list, empty } = contract("Select").parts
  expect(empty!.about).toContain(
    "While the list is open then, it has the focus itself and shows no focus line.",
  )
  expect(list).not.toHaveProperty("ring")
})

test("Enter and Space leave a Select open when there is no active row", () => {
  const press = contract("Select").keys!.find(({ key }) => key === "Enter, Space")
  expect(press?.does).toContain("Without an active row it does nothing.")
})

test("a Combobox says what is active, what the chevron does and what is announced", () => {
  const { input, chevron, highlight, list } = contract("Combobox").parts
  expect(list!.about).toContain("With `filter` off it shows all the options the application gives it")
  expect(list!.about).toContain("without regard to case or accents")
  expect(highlight!.about).toContain("the chosen row is active, and without a choice none is")
  expect(highlight!.about).toContain("The first match becomes active as soon as something is typed")
  expect(chevron!.about).toContain("closes the list")
  expect(input!.about).toContain("A press on it while the list is open moves the caret")
  expect(input!.about).toContain("active descendant only after an arrow key")
})

/** Whether everything in `part` stands in `whole` too. A list has to be the same, entry by entry. */
function holds(part: unknown, whole: unknown): boolean {
  if (typeof part !== "object" || part === null) return part === whole
  if (typeof whole !== "object" || whole === null || Array.isArray(part) !== Array.isArray(whole))
    return false
  if (Array.isArray(part) && part.length !== (whole as unknown[]).length) return false
  return Object.entries(part).every(([key, inner]) => holds(inner, whole[key as never]))
}

/** The ways to each text, number, yes or no and empty list in something. */
const leavesOf = (one: unknown): string[][] =>
  typeof one !== "object" || one === null || Object.keys(one).length === 0
    ? [[]]
    : Object.entries(one).flatMap(([key, inner]) => leavesOf(inner).map((way) => [key, ...way]))

/** A copy in which something else stands at the end of one way. */
const spoiled = <T>(one: T, way: string[]): T =>
  changed(one, (copy) => {
    let inner = copy as never as { [key: string]: never }
    for (const key of way.slice(0, -1)) inner = inner[key]!
    inner[way.at(-1)!] = "something else" as never
  })

/** A case or example with the defaults of the options it leaves out. */
const whole = <T extends Case | Example>(name: string, one: T) => ({
  ...one,
  with: {
    ...Object.fromEntries(
      Object.entries(contract(name).options).map(([key, option]) => [key, option.default]),
    ),
    ...one.with,
  },
})

type Asked = { [key in keyof Case]?: unknown }

describe("the cases that components.md and the tickets ask for", () => {
  const DISABLED = { disabled: true }
  const NO_CHOICE = {
    value: null,
    multiple: false,
    items: [{ value: "system" }, { value: "light" }, { value: "dark" }],
  }
  const FORMAT = {
    multiple: true,
    value: ["bold"],
    items: [{ value: "bold" }, { value: "italic" }, { value: "underline" }],
  }
  const RESPONSIVE = {
    fixture: "with-media-and-actions",
    with: { orientation: "responsive" },
    do: [],
  }
  const BESIDE_THE_TITLE = ["media", "before", "title"]
  const MODELS = [
    { value: "kestrel-3-large-2026-11-preview" },
    { value: "merlin-1-code", label: "merlin-1-code" },
    { value: "merlin-1-code-mini", label: "merlin-1-code-mini" },
  ]
  const typed = (text: string) => [...text].map((_, end) => ["onQueryChange", text.slice(0, end + 1)])

  const ASKED: [component: string, what: string, asked: Asked][] = [
    [
      "Toggle",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "control" }, { key: "Space" }],
        expect: { options: { pressed: false }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "ToggleGroup",
      "Tab into a group without a choice chooses nothing",
      {
        with: NO_CHOICE,
        do: [{ key: "Tab" }],
        expect: { options: { value: null }, events: [], focus: "item/system" },
      },
    ],
    [
      "ToggleGroup",
      "Space then chooses the first item",
      {
        with: NO_CHOICE,
        do: [{ key: "Tab" }, { key: "Space" }],
        expect: {
          options: { value: "system" },
          events: [["onValueChange", "system"]],
          focus: "item/system",
        },
      },
    ],
    [
      "ToggleGroup",
      "with several choices, ArrowRight only moves the focus",
      {
        with: FORMAT,
        do: [{ focus: "item/bold" }, { key: "ArrowRight" }],
        expect: { options: { value: ["bold"] }, events: [], focus: "item/italic" },
      },
    ],
    [
      "ToggleGroup",
      "with several choices, Space adds the item to the list, in the order of the items",
      {
        with: FORMAT,
        do: [{ focus: "item/bold" }, { key: "ArrowRight" }, { key: "Space" }],
        expect: {
          options: { value: ["bold", "italic"] },
          events: [["onValueChange", ["bold", "italic"]]],
          focus: "item/italic",
        },
      },
    ],
    [
      "ToggleGroup",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "item/system" }, { key: "Space" }],
        expect: { options: { value: null }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "Tabs",
      "a disabled tab ignores the pointer and the keyboard, and is announced as disabled",
      {
        with: { items: [{}, { value: "model", disabled: true }, {}], value: "general" },
        do: [{ press: "tab/model" }, { key: "Space" }],
        expect: {
          options: { value: "general" },
          events: [],
          focus: null,
          accessOf: { "tab/model": { role: "tab", disabled: true } },
        },
      },
    ],
    [
      "Checkbox",
      "a description and invalid are both announced",
      {
        with: { description: "Only inside the project folder.", invalid: true },
        do: [],
        expect: { access: { description: "Only inside the project folder.", invalid: true } },
      },
    ],
    [
      "Checkbox",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "square" }, { key: "Space" }],
        expect: { options: { checked: false }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "RadioGroup",
      "ArrowRight goes to the next item",
      {
        with: { value: "quick" },
        do: [{ focus: "ring/quick" }, { key: "ArrowRight" }],
        expect: {
          options: { value: "balanced" },
          events: [["onValueChange", "balanced"]],
          focus: "ring/balanced",
        },
      },
    ],
    [
      "RadioGroup",
      "ArrowLeft goes to the item before",
      {
        with: { value: "balanced" },
        do: [{ focus: "ring/balanced" }, { key: "ArrowLeft" }],
        expect: { options: { value: "quick" }, events: [["onValueChange", "quick"]], focus: "ring/quick" },
      },
    ],
    [
      "RadioGroup",
      "neither Tab nor Enter chooses",
      {
        with: { value: null, items: [{ value: "quick" }, { value: "balanced" }, { value: "thorough" }] },
        do: [{ key: "Tab" }, { key: "Enter" }],
        expect: { options: { value: null }, events: [], focus: "ring/quick" },
      },
    ],
    [
      "RadioGroup",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "ring/quick" }, { key: "Space" }],
        expect: { options: { value: null }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "Badge",
      "without live, it is plain text",
      { with: { label: "New", live: false }, do: [], expect: { access: { role: "none", name: "New" } } },
    ],
    [
      "Badge",
      "without live, a new label is not announced by itself",
      {
        with: { label: "New", live: false },
        do: [{ set: { label: "Updated" } }],
        expect: { announced: [], access: { role: "none", name: "Updated" } },
      },
    ],
    [
      "Item",
      "in responsive the actions stand below the text at 639",
      {
        ...RESPONSIVE,
        window: { width: 639, height: 800 },
        only: ["web", "egui"],
        expect: { place: [["actions", "below", "description"], BESIDE_THE_TITLE] },
      },
    ],
    [
      "Item",
      "in responsive the actions stand beside the text at 640",
      {
        ...RESPONSIVE,
        window: { width: 640, height: 800 },
        only: ["web", "egui"],
        expect: { place: [["actions", "after", "description"], BESIDE_THE_TITLE] },
      },
    ],
    [
      "Item",
      "in Flutter they stand below the text at 1200 too",
      {
        ...RESPONSIVE,
        window: { width: 1200, height: 800 },
        only: ["flutter"],
        expect: { place: [["actions", "below", "description"], BESIDE_THE_TITLE] },
      },
    ],
    [
      "Input",
      "with readOnly, Enter fires nothing",
      {
        with: { readOnly: true },
        do: [{ focus: "control" }, { key: "Enter" }],
        expect: { events: [], focus: "control" },
      },
    ],
    [
      "Input",
      "with readOnly, the text can be selected and nothing changes",
      {
        with: { value: "abc", readOnly: true },
        do: [{ focus: "control" }, { type: "x" }, { key: "End" }, { key: "Shift+Home" }],
        expect: { options: { value: "abc" }, events: [], focus: "control", selection: "abc" },
      },
    ],
    [
      "Input",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "control" }, { type: "kes" }, { key: "Enter" }],
        expect: { options: { value: "" }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "Textarea",
      "a third line makes it 20 higher",
      {
        do: [
          { focus: "control" },
          { type: "1" },
          { key: "Enter" },
          { type: "2" },
          { key: "Enter" },
          { type: "3" },
        ],
        expect: { options: { value: "1\n2\n3" }, size: { control: { height: 64 + 20 } } },
      },
    ],
    [
      "Textarea",
      "the ninth line does not",
      {
        do: [
          { focus: "control" },
          { type: "1" },
          ...["2", "3", "4", "5", "6", "7", "8", "9"].flatMap((line) => [{ key: "Enter" }, { type: line }]),
        ],
        expect: {
          options: { value: "1\n2\n3\n4\n5\n6\n7\n8\n9" },
          size: { control: { height: 24 + 8 * 20 } },
        },
      },
    ],
    [
      "Textarea",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "control" }, { type: "kes" }, { key: "Enter" }],
        expect: { options: { value: "" }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "InputGroup",
      "both texts and the description of the Field are announced",
      {
        fixture: "limit-in-a-field",
        with: { start: "$", end: "per day" },
        expect: { accessOf: { "input.control": { description: "$ per day Sessions stop at this amount." } } },
      },
    ],
    [
      "InputGroup",
      "at the end the text stands before the icon, and the icon before the Buttons",
      {
        fixture: "with-button",
        with: { end: "per day", endIcon: "info" },
        do: [],
        expect: {
          place: [
            ["endText", "before", "endIcon"],
            ["endIcon", "before", "reset.control"],
          ],
        },
      },
    ],
    [
      "InputGroup",
      "with a disabled Input nothing takes the pointer or the keyboard, and the Input fires nothing",
      {
        fixture: "counted-disabled",
        do: [
          { press: "input.control" },
          { type: "7" },
          { key: "Enter" },
          { press: "reset.control" },
          { key: "Enter" },
        ],
        expect: {
          focus: null,
          accessOf: {
            "input.control": { value: "40.00", disabled: true },
            "reset.control": { disabled: true },
            "count.badge": { name: "0 events" },
          },
        },
      },
    ],
    [
      "InputGroup",
      "a value that the application sets shows, and the Input fires nothing",
      {
        fixture: "counted",
        do: [{ press: "reset.control" }],
        expect: { accessOf: { "input.control": { value: "25.00" }, "count.badge": { name: "0 events" } } },
      },
    ],
    [
      "Field",
      "required is announced",
      {
        fixture: "with-input",
        with: { required: true },
        expect: { accessOf: { "input.control": { required: true } } },
      },
    ],
    [
      "Field",
      "a press on the label puts the caret into the Input",
      { fixture: "with-input", do: [{ press: "label" }], expect: { focus: "input.control" } },
    ],
    [
      "Dialog",
      "the title is a heading of level 2",
      { expect: { accessOf: { title: { role: "heading", level: 2, name: "Add a command" } } } },
    ],
    [
      "Popover",
      "a press outside closes it",
      {
        do: [{ focus: "trigger.control" }, { key: "Enter" }, { press: "outside.control" }],
        expect: {
          events: [
            ["onOpenChange", true],
            ["onOpenChange", false],
          ],
          visible: { panel: false },
        },
      },
    ],
    [
      "DropdownMenu",
      "the event of a radio row carries that row",
      {
        do: [{ focus: "trigger.control" }, { key: "ArrowUp" }, { key: "Space" }],
        expect: {
          events: [
            ["onOpenChange", true],
            ["row/compact.onValueChange", "compact"],
          ],
          visible: { panel: true },
        },
      },
    ],
    [
      "Toast",
      "F6 goes to the toast itself when it has no action",
      {
        fixture: "toaster",
        with: { action: undefined },
        do: [{ press: "notify.control" }, { key: "F6" }],
        expect: { focus: "toast", visible: { toast: true } },
      },
    ],
    [
      "Toast",
      "its title and its description are announced, without its action",
      {
        fixture: "toaster",
        with: {
          title: "Command removed",
          description: "The agent asks before it runs again.",
          action: { label: "Undo" },
        },
        do: [{ press: "notify.control" }],
        expect: { announced: ["Command removed The agent asks before it runs again."] },
      },
    ],
    [
      "Select",
      "without an option it opens and says so, and Enter does nothing there",
      {
        with: { options: [] },
        do: [{ focus: "trigger" }, { key: "Enter" }, { key: "Enter" }],
        expect: {
          options: { open: true, value: null },
          events: [["onOpenChange", true]],
          visible: { empty: true },
        },
      },
    ],
    [
      "Select",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: { value: "md", ...DISABLED },
        do: [{ press: "trigger" }, { key: "Enter" }, { key: "l" }],
        expect: { options: { open: false, value: "md" }, events: [], focus: null, access: DISABLED },
      },
    ],
    [
      "Combobox",
      "disabled, it ignores the pointer and the keyboard",
      {
        with: DISABLED,
        do: [{ press: "trigger" }, { type: "kes" }, { key: "Enter" }],
        expect: {
          options: { open: false, value: null, query: "" },
          events: [],
          focus: null,
          access: DISABLED,
        },
      },
    ],
    [
      "Combobox",
      "with filter off, a row need not contain the query and loading keeps the text and list",
      {
        with: { filter: false, options: [{ value: "swift", label: "Swift" }] },
        do: [{ press: "trigger" }, { type: "bird" }, { set: { loading: true } }],
        expect: {
          options: { open: true, query: "bird" },
          events: [["onOpenChange", true], ...typed("bird")],
          visible: { "row/swift": true, spinner: true },
          focus: "input",
        },
      },
    ],
    [
      "Combobox",
      "of several matches Enter chooses the first",
      {
        with: { options: MODELS, filter: true, value: null, query: "", open: false },
        do: [{ press: "trigger" }, { type: "merlin" }, { key: "Enter" }],
        expect: {
          options: { open: false, value: "merlin-1-code", query: "" },
          events: [
            ["onOpenChange", true],
            ...typed("merlin"),
            ["onValueChange", "merlin-1-code"],
            ["onQueryChange", ""],
            ["onOpenChange", false],
          ],
        },
      },
    ],
    [
      "Combobox",
      "an arrow key goes on to the next match",
      {
        with: { options: MODELS, filter: true, value: null, query: "", open: false },
        do: [{ press: "trigger" }, { type: "merlin" }, { key: "ArrowDown" }, { key: "Enter" }],
        expect: { options: { open: false, value: "merlin-1-code-mini" } },
      },
    ],
    [
      "Combobox",
      "typing alone announces no row",
      {
        with: { options: MODELS, filter: true, value: null, query: "", open: false },
        do: [{ press: "trigger" }, { type: "merlin" }],
        expect: { announced: [], focus: "input" },
      },
    ],
    [
      "Combobox",
      "in Flutter the row that an arrow key reaches is announced, and the focus stays in the field",
      {
        with: { options: MODELS, filter: true, value: null, query: "", open: false },
        do: [{ press: "trigger" }, { type: "merlin" }, { key: "ArrowDown" }],
        expect: { announced: ["merlin-1-code-mini"], focus: "input" },
        only: ["flutter"],
      },
    ],
  ]

  for (const [name, what, request] of ASKED)
    test(`${name}: ${what}`, () => {
      const asked = { only: undefined, ...request }
      const found = contract(name)
        .cases.map((one) => whole(name, one))
        .filter((one) => holds(asked, one))
      expect(found.length).toBeGreaterThan(0)
      if (name === "ToggleGroup" && found[0]!.do[0]?.key === "Tab") {
        const chosen = changed(found[0]!, (copy) => (copy.with!["value"] = "system"))
        expect(holds(asked, chosen)).toBe(false)
      }
      if (!asked.only) expect(holds(asked, { ...found[0], only: ["web"] })).toBe(false)
      // Whatever is asked for has a say: with something else in its place, or without the last step, the
      // case is no longer the one.
      for (const way of leavesOf(asked)) expect(holds(asked, spoiled(found[0]!, way))).toBe(false)
      if (asked.do && found[0]!.do.length > 0)
        expect(
          holds(
            asked,
            changed(found[0]!, (copy) => copy.do.pop()),
          ),
        ).toBe(false)
    })
})

describe("a part that exists several times", () => {
  /** Everything of a case or an example that names a part, with the event `row/copy-path.onPress` too. */
  const partsIn = ({ do: steps = [], expect }: Pick<Example, "do"> & Partial<Case>): string[] =>
    [
      ...steps.flatMap(({ focus, press, hover, hold }) => [focus, press, hover, hold?.part]),
      expect?.focus,
      ...[expect?.visible, expect?.accessOf, expect?.size].flatMap((parts) => Object.keys(parts ?? {})),
      ...(expect?.place ?? []).flatMap(([part, , other]) => [part, other]),
      ...(expect?.events ?? []).map(([event]) => event.replace(/\.on[A-Z]\w*$/, "")),
    ].filter((part) => typeof part === "string")

  /** The field of every entry in some options, also of the entries in an entry. */
  const fieldsIn = (one: unknown, field: string): string[] =>
    typeof one !== "object" || one === null
      ? []
      : Object.entries(one).flatMap(([key, inner]) =>
          key === field && typeof inner === "string" ? [inner] : fieldsIn(inner, field),
        )

  const asName = (label: string) => label.toLowerCase().replaceAll(" ", "-")
  const quoted = (about: string, sign: string) => about.split(sign).filter((_, index) => index % 2 === 1)

  /** The parts that no entry has. In a menu an entry is called by its label, elsewhere by its value. */
  const unknownIn = (one: Contract, scene: Example | Case): string[] => {
    const isMenu = one.name === "DropdownMenu"
    const about = one.fixtures?.[scene.fixture ?? ""]?.about ?? ""
    const given = [scene.with, ...(scene.do ?? []).map(({ set }) => set)]
    const lists = Object.keys(one.options).filter((name) => one.options[name]!.type === "list")
    const entries = given.flatMap((options) => lists.map((list) => options?.[list]))
    const own = isMenu
      ? [...fieldsIn(entries, "label"), ...quoted(about, '"')].map(asName)
      : fieldsIn(entries, "value")
    return partsIn(scene).filter((part) => {
      const [, use, entry] = /^(?:([^./]+)\.)?[^./]+\/(.+)$/.exec(part) ?? []
      if (entry === undefined) return false
      // The entries of another component stand in the fixture that brings it along.
      return !(use === undefined ? own : quoted(about, "`")).includes(entry)
    })
  }

  test("is named after the value of its entry, and a row of a menu after its label", () => {
    const unknown = design.contracts.flatMap((one) =>
      [...one.cases, ...examples(one.name)].flatMap((scene) =>
        unknownIn(one, scene).map((part) => `${one.name}, ${"it" in scene ? scene.it : scene.name}: ${part}`),
      ),
    )
    expect(unknown).toEqual([])
  })

  test("is found under the name of no entry", () => {
    const label = contract("Label")
    const scene = label.cases.find(({ fixture }) => fixture === "with-radio-group")!
    const steps = (part: string) => ({ ...scene, do: [{ hover: part }], expect: {} })
    expect(unknownIn(label, steps("group.ring/balanced"))).toEqual([])
    expect(unknownIn(label, steps("group.ring/Balanced"))).toEqual(["group.ring/Balanced"])

    const size = { name: "rows", with: { options: [{ value: "lg", label: "Large" }] } }
    const hovers = (part: string) => ({ ...size, do: [{ hover: part }] })
    expect(unknownIn(contract("Select"), hovers("row/lg"))).toEqual([])
    expect(unknownIn(contract("Select"), hovers("row/large"))).toEqual(["row/large"])
  })
})

describe("the fixtures", () => {
  // What the builders of these components had at the base of their tickets.
  const HAD: { [component: string]: string[] } = {
    Tabs: ["Button", "Switch"],
    Badge: ["Button", "Switch", "Spinner"],
    Card: ["Button", "Switch", "Spinner"],
    Item: ["Button", "Switch", "Spinner"],
    Separator: ["Button", "Switch", "Spinner"],
    Typography: ["Button", "Switch", "Spinner"],
    Popover: ["Button"],
  }

  for (const [name, had] of Object.entries(HAD))
    test(`of ${name} hold ${had.join(", ")} and plain text only`, () => {
      const others = COMPONENTS.filter((one) => one.name !== name && !had.includes(one.name))
      for (const { about, uses } of Object.values(contract(name).fixtures ?? {})) {
        expect(Object.values(uses).filter((component) => !had.includes(component))).toEqual([])
        const words = about.replaceAll(/"[^"]*"/g, "")
        expect(others.filter(({ title }) => words.includes(title)).map(({ title }) => title)).toEqual([])
      }
    })

  test("give each plain text its style and its colour", () => {
    const abouts = design.contracts.flatMap(({ fixtures = {} }) =>
      Object.values(fixtures).map(({ about }) => about),
    )
    const plain = abouts
      .flatMap((about) => about.split(/(?<=\.) (?=[A-Z])/))
      .filter((one) => /plain text/.test(one))
    expect(plain.length).toBeGreaterThan(3)
    for (const sentence of plain)
      expect(sentence).toMatch(/`(body|label|caption)` (and|in) `(foreground|mutedForeground)`/)
  })

  test("of a panel stand in the window of each example", () => {
    // The page of an example keeps 12 on each side of it.
    for (const name of ["Popover", "Tooltip"])
      for (const { name: example, fixture, window } of examples(name)) {
        const height = Number(/ (\d+) high\./.exec(contract(name).fixtures![fixture!]!.about)?.[1])
        expect({ example, fits: height + 24 <= (window?.height ?? 800) }).toEqual({ example, fits: true })
      }
  })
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
    const ROW = "with-media-and-actions"
    const SAID: [component: string, Partial<Example> & { name: string }][] = [
      ["Card", { name: "with-footer", fixture: "with-footer" }],
      ["Card", { name: "with-action", fixture: "with-action" }],
      ["Item", { name: "horizontal", fixture: ROW, with: { orientation: "horizontal" } }],
      ["Item", { name: "vertical", fixture: ROW, with: { orientation: "vertical" } }],
      ["Item", { name: "responsive", fixture: ROW, with: { orientation: "responsive" } }],
      ["Separator", { name: "horizontal", with: { orientation: "horizontal" } }],
      ["Separator", { name: "vertical", fixture: "in-a-row", with: { orientation: "vertical" } }],
      [
        "Toast",
        {
          name: "focus",
          with: { action: { label: "Undo" } },
          do: [{ press: "notify.control" }, { key: "F6" }],
        },
      ],
      [
        "Toast",
        {
          name: "focus-without-action",
          with: { action: undefined },
          do: [{ press: "notify.control" }, { key: "F6" }],
        },
      ],
      ["Select", { name: "no-results", with: { options: [], open: true } }],
      ["Popover", { name: "higher-than-its-window", fixture: "rules", with: { open: true } }],
    ]
    for (const [name, said] of SAID) {
      const found = examples(name).filter((one) => holds(said, whole(name, one)))
      expect({ name, example: said.name, found: found.length }).toEqual({
        name,
        example: said.name,
        found: 1,
      })
      for (const way of leavesOf(said)) expect(holds(said, spoiled(whole(name, found[0]!), way))).toBe(false)
    }
    expect(examples("Tabs").every(({ fixture }) => fixture === "settings")).toBe(true)
    expect(examples("Toast").every(({ fixture }) => fixture === "toaster")).toBe(true)
  })

  test("of a Badge are live where the label is the state of a connection", () => {
    const states = examples("Badge").filter(({ with: options }) =>
      /connect/i.test(String(options?.["label"])),
    )
    expect(states.length).toBeGreaterThan(5)
    expect(states.filter(({ with: options }) => options?.["live"] !== true).map(({ name }) => name)).toEqual(
      [],
    )
  })

  test("show a long text, or a list that is longer than its place", () => {
    const longest = (value: unknown): number =>
      typeof value === "string"
        ? value.length
        : typeof value === "object" && value !== null
          ? Math.max(0, ...Object.values(value).map(longest))
          : 0
    const isLong = ({ name, with: options }: Example) =>
      name === "long-list" || (name === "long-text" && longest(options) >= 25)
    // These three have no text that an application gives them and that is drawn.
    const without = design.contracts
      .map(({ name }) => name)
      .filter((name) => !["Spinner", "Switch", "Separator"].includes(name))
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
  expect(contract("Tabs").differences?.web?.join(" ")).toContain("has square corners")
  expect(contract("Tabs").differences?.flutter?.join(" ")).toContain("always stands 16 below the list")
})
