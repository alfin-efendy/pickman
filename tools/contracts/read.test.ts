import { describe, expect, test } from "bun:test"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { DESIGN_ROOT } from "../generate/tokens"
import { readContract, readContracts, readDesign } from "./read"
import { refusalsOf, refusalsOfExamples, trial, type Loose } from "./test/trial"

/** Hands on a copy of design/ that a test may change, and takes it away again. */
function withDesign<Found>(look: (place: string) => Found): Found {
  const place = mkdtempSync(join(tmpdir(), "pickman-design-"))
  try {
    cpSync(DESIGN_ROOT, place, { recursive: true })
    return look(place)
  } finally {
    rmSync(place, { recursive: true, force: true })
  }
}

/** The one refusal of a change, or all of them side by side when there are more or none. */
const only = (lines: string[]) => (lines.length === 1 ? lines[0]! : lines.join("\n") || "nothing was refused")

describe("a contract that names something unknown", () => {
  test("a token", () => {
    const line = only(refusalsOf((c) => (c.parts.control.fill.variant.primary = "{color.primry.fill}")))
    expect(line).toStartWith("trial.json at parts.control.fill.variant.primary: ")
    expect(line).toContain("color.primry.fill")
  })

  test("a token in a movement and in the press area", () => {
    expect(only(refusalsOf((c) => (c.motion[0].spring = "{motion.spring.bounce}")))).toContain(
      "trial.json at motion[0].spring: there is no token motion.spring.bounce",
    )
    expect(only(refusalsOf((c) => (c.access.press = "{control.pointer.xl}")))).toContain(
      "trial.json at access.press: there is no token control.pointer.xl",
    )
  })

  test("a token of another kind than the property takes", () => {
    const line = only(refusalsOf((c) => (c.parts.control.fill = "{space.s4}")))
    expect(line).toContain("parts.control.fill")
    expect(line).toContain("a colour")
    expect(only(refusalsOf((c) => (c.parts.label.text = "{text.label.size}")))).toContain("a text style")
    expect(refusalsOf((c) => (c.parts.label.text = "{text.label}"))).toEqual([])
  })

  test("an axis", () => {
    const line = only(refusalsOf((c) => (c.parts.control.gap = { size: { sm: 4 } })))
    expect(line).toStartWith("trial.json at parts.control.gap.size: there is no axis size")
    expect(line).toContain("variant")
  })

  test("an entry", () => {
    const line = only(refusalsOf((c) => (c.parts.control.gap = { variant: { outline: 4 } })))
    expect(line).toStartWith("trial.json at parts.control.gap.variant.outline: ")
    expect(line).toContain("no entry outline")
    expect(line).toContain("primary, ghost")
  })

  test("an entry of each built-in axis, of a yes or no, and of any other option", () => {
    const gap = (value: Loose) => refusalsOf((c) => (c.parts.control.gap = value))
    expect(only(gap({ choice: { chosen: 4 } }))).toContain("no entry chosen")
    expect(only(gap({ state: { hovered: 4 } }))).toContain("no entry hovered")
    expect(only(gap({ device: { mouse: 4 } }))).toContain("no entry mouse")
    expect(only(gap({ window: { narrow: 4 } }))).toContain("no entry narrow")
    expect(only(gap({ pressed: { on: 4 } }))).toContain("no entry on")
    expect(only(gap({ label: { true: 4 } }))).toContain("no entry true")
    expect(gap({ label: { set: 4, unset: { pressed: { true: 1, false: 2 } } } })).toEqual([])
  })

  test("a kind of entry, and a field that its kind does not have", () => {
    const height = (value: Loose) => refusalsOf((c) => (c.parts.row.height = value))
    expect(only(height({ entry: { radio: 4 } }))).toContain("no entry radio")
    expect(only(height({ entry: { action: { on: { true: 4 } } } }))).toContain("no axis on")
    expect(height({ on: { true: 4 } })).toEqual([])
  })

  test("an axis in a role, where only an option or entry may stand", () => {
    expect(only(refusalsOf((c) => (c.access.role = { state: { rest: "button" } })))).toContain(
      "no axis state",
    )
    expect(refusalsOf((c) => (c.access.role = { pressed: { true: "button", false: "switch" } }))).toEqual([])
  })

  test("a part, wherever a contract names one", () => {
    const places: [string, (c: Loose) => void][] = [
      ["parts.label.on", (c) => (c.parts.label.on = "contrl")],
      ["motion[0].what", (c) => (c.motion[0].what = "contrl.scale")],
      ["access.parts.contrl", (c) => (c.access.parts = { contrl: { role: "button" } })],
      ["cases[0].do[0].press", (c) => (c.cases[0].do = [{ press: "contrl" }])],
      ["cases[0].do[0].hold.part", (c) => (c.cases[0].do = [{ hold: { part: "contrl", ms: 5 } }])],
      ["cases[0].expect.focus", (c) => (c.cases[0].expect.focus = "contrl/one")],
      ["cases[0].expect.visible.contrl", (c) => (c.cases[0].expect.visible = { contrl: true })],
      ["cases[0].expect.accessOf.contrl", (c) => (c.cases[0].expect.accessOf = { contrl: { name: "A" } })],
      ["cases[0].expect.size.contrl", (c) => (c.cases[0].expect.size = { contrl: { width: 5 } })],
      ["cases[0].expect.place[0][2]", (c) => (c.cases[0].expect.place = [["label", "inside", "contrl"]])],
      ["cases[0].expect.events[0]", (c) => (c.cases[0].expect.events = [["contrl/one.onPress"]])],
    ]
    for (const [at, change] of places) {
      const line = only(refusalsOf(change))
      expect(line).toStartWith(`trial.json at ${at}: `)
      expect(line).toContain("no part contrl")
    }
  })

  test("a fixture, and a component that is none of the 26", () => {
    expect(only(refusalsOf((c) => (c.cases[0].fixture = "trio")))).toStartWith(
      "trial.json at cases[0].fixture: there is no fixture trio",
    )
    expect(only(refusalsOf((c) => (c.fixtures.pair.uses.other = "Slider")))).toStartWith(
      "trial.json at fixtures.pair.uses.other: there is no component Slider",
    )
  })

  test("a movement that another one follows, an event, and an option in a case", () => {
    expect(
      only(
        refusalsOf((c) => c.motion.push({ what: "label.x", when: "x", follows: "label.y", values: [0, 1] })),
      ),
    ).toContain("there is no movement label.y")
    expect(only(refusalsOf((c) => (c.cases[0].expect.events = [["onOpenChange", true]])))).toContain(
      "there is no event onOpenChange",
    )
    expect(
      refusalsOf((c) => (c.cases[0].expect.events = [["onPressedChange", true], ["row/a.onPress"]])),
    ).toEqual([])
    expect(only(refusalsOf((c) => (c.cases[0].with.sizze = "sm")))).toStartWith(
      "trial.json at cases[0].with.sizze: there is no option sizze",
    )
    expect(only(refusalsOf((c) => (c.cases[0].expect.options = { variant: "outline" })))).toContain("outline")
    expect(only(refusalsOf((c) => (c.access.name = "title")))).toContain("there is no option title")
  })

  test("a name in access is an option, a field of an entry or a field of a group", () => {
    const group = { type: "group", fields: { title: { type: "string" }, onPress: { type: "event" } } }
    const named = (name: string, place: (c: Loose) => void) =>
      refusalsOf((c) => {
        place(c)
        c.access.parts = { row: { role: "button", name } }
      })
    const alone = (c: Loose) => (c.options.undo = group)
    const inEntry = (c: Loose) => (c.options.items.entries.action.undo = group)
    for (const place of [alone, inEntry]) {
      expect(named("title", place)).toEqual([])
      expect(named("on", place)).toEqual([])
      expect(only(named("titel", place))).toStartWith(
        "trial.json at access.parts.row.name: there is no option and no field titel",
      )
    }
  })

  test("the entries of a list inside a group are known as those of any other list", () => {
    const withList = (change: (c: Loose) => void) =>
      refusalsOf((c) => {
        const entries = { link: { title: { type: "string" }, onOpen: { type: "event" } } }
        c.options.more = { type: "group", fields: { links: { type: "list", entries } } }
        change(c)
      })
    expect(withList((c) => (c.parts.row.height = { entry: { link: 4 } }))).toEqual([])
    expect(withList((c) => (c.parts.row.height = { title: { set: 4 } }))).toEqual([])
    expect(withList((c) => (c.access.parts = { row: { role: "link", name: "title" } }))).toEqual([])
    expect(withList((c) => (c.cases[0].expect.events = [["row/a.onOpen"]]))).toEqual([])
    expect(only(withList((c) => (c.parts.row.height = { entry: { lnk: 4 } })))).toContain("no entry lnk")
  })

  test("an entry below a field that its kind does not have, in this order too", () => {
    const height = (value: Loose) =>
      refusalsOf((c) => {
        c.options.items.entries.check.tone = { type: "enum", values: ["calm", "loud"] }
        c.parts.row.height = value
      })
    expect(only(height({ tone: { calm: { entry: { action: 4 } } } }))).toStartWith(
      "trial.json at parts.row.height.tone.calm.entry.action: the axis entry has no entry action",
    )
    expect(only(height({ on: { true: { entry: { action: 4 } } } }))).toContain("no entry action")
    // A yes or no that a kind does not have is a no.
    expect(height({ on: { true: 8, false: { entry: { action: 4, check: 6 } } } })).toEqual([])
    expect(height({ tone: { calm: { entry: { check: 4 } } } })).toEqual([])
  })

  test("an entry of a borrowed list below a field of the entry around it", () => {
    const height = (rows: Loose, entry: string) =>
      refusalsOf((c) => {
        const tone = { type: "enum", values: ["calm", "loud"], required: true }
        c.options.items.entries = { line: {}, heading: { tone, rows: { type: "list", entries: rows } } }
        c.parts.row.height = { tone: { calm: { entry: { [entry]: 4 } } } }
      })
    expect(height({ inner: {} }, "inner")).toEqual([])
    expect(height("items", "line")).toEqual([])
    expect(height("items", "heading")).toEqual([])
    expect(only(height("items", "lin"))).toContain("no entry lin")
  })

  test("an option or a value in the if of a movement", () => {
    const when = (given: Loose, change: (c: Loose) => void = () => {}) =>
      refusalsOf((c) => {
        c.motion[0].if = given
        change(c)
      })
    expect(only(when({ varient: "ghost" }))).toStartWith(
      "trial.json at motion[0].if.varient: there is no option varient",
    )
    const line = only(when({ variant: "pill" }))
    expect(line).toStartWith("trial.json at motion[0].if.variant: ")
    expect(line).toContain("primary, ghost")
    expect(line).toContain('"pill"')
    expect(only(when({ pressed: "yes" }))).toContain("true or false")
    // An option with a default is never unset, and neither is a yes or no.
    expect(only(when({ variant: null }))).toStartWith("trial.json at motion[0].if.variant: ")
    expect(only(when({ pressed: null }))).toStartWith("trial.json at motion[0].if.pressed: ")
    expect(when({ variant: "ghost", pressed: true })).toEqual([])
    expect(when({ hint: null }, (c) => (c.options.hint = { type: "string" }))).toEqual([])
  })

  test("a value in the if of a movement, for a field of an entry or of a group", () => {
    const when = (given: Loose) =>
      refusalsOf((c) => {
        c.options.undo = { type: "group", fields: { strong: { type: "boolean" } } }
        c.options.items.entries.check.variant = { type: "enum", values: ["round", "flat"] }
        c.motion[0].if = given
      })
    expect(when({ on: true })).toEqual([])
    expect(when({ strong: true })).toEqual([])
    expect(when({ undo: { strong: true } })).toEqual([])
    expect(only(when({ on: "yes" }))).toStartWith("trial.json at motion[0].if.on: ")
    expect(only(when({ strong: 1 }))).toStartWith("trial.json at motion[0].if.strong: ")
    expect(only(when({ undo: { strong: 1 } }))).toStartWith("trial.json at motion[0].if.undo.strong: ")
    // One name for an option and for a field: a value of either is right.
    expect(when({ variant: "ghost" })).toEqual([])
    expect(when({ variant: "flat" })).toEqual([])
    expect(only(when({ variant: "pill" }))).toStartWith("trial.json at motion[0].if.variant: ")
  })

  test("an option in the if of a movement that a platform of that movement does not have", () => {
    const when = (platforms: Loose) =>
      refusalsOf((c) => {
        c.options.raised = { type: "boolean", default: false, only: ["web"] }
        Object.assign(c.motion[0], { if: { raised: true } }, platforms)
      })
    expect(only(when({}))).toContain("the option raised does not exist on flutter, egui")
    expect(when({ only: ["web"] })).toEqual([])
  })

  test("a value that an event of a case cannot carry", () => {
    const fires = (...event: Loose[]) => refusalsOf((c) => (c.cases[0].expect.events = [event]))
    const line = only(fires("onPressedChange", "yes"))
    expect(line).toStartWith("trial.json at cases[0].expect.events[0][1]: ")
    expect(line).toContain("true or false")
    expect(only(fires("onPressedChange", null))).toContain("cases[0].expect.events[0][1]")
    expect(fires("onPressedChange", false)).toEqual([])
    // The contract does not say what an event without an option carries.
    expect(fires("onPress", "anything")).toEqual([])
    const chosen = (value: Loose) =>
      refusalsOf((c) => {
        c.options.value = { type: "entry", default: null, event: "onValueChange" }
        c.cases[0].expect.events = [["onValueChange", value]]
      })
    expect(chosen("light")).toEqual([])
    expect(chosen(null)).toEqual([])
    expect(only(chosen(5))).toContain("a text")
  })
})

describe("a part of another component", () => {
  const press = (part: string, fixture?: string) =>
    refusalsOf((c) => Object.assign(c.cases[0], { do: [{ press: part }], ...(fixture && { fixture }) }))

  test("is named with the name that the fixture gives that component", () => {
    expect(press("other.control", "pair")).toEqual([])
    expect(only(press("other.lid", "pair"))).toContain("Button has no part lid")
    expect(only(press("another.control", "pair"))).toContain("another")
    expect(only(press("other.control"))).toContain("other")
  })

  test("is refused while the contract of that component is not there, and the fixture alone is not", () => {
    // Tabs has a contract one day, so this looks at a design folder without it.
    withDesign((place) => {
      rmSync(join(place, "components", "tabs.json"), { force: true })
      const refused = (change: Loose) =>
        readContract(
          trial((c) => Object.assign(c.cases[0], { fixture: "pair", ...change })),
          {
            designRoot: place,
          },
        ).refusals.map(({ reason }) => reason)
      expect(only(refused({ do: [{ press: "later.panel" }] }))).toContain("the contract of Tabs is not there")
      expect(refused({})).toEqual([])
    })
  })
})

describe("a name that a language reserves", () => {
  const option = (name: string, rest: Loose = {}) =>
    refusalsOf((c) => (c.options[name] = { type: "string", ...rest }))

  test("type is reserved in Rust", () => {
    const line = only(option("type"))
    expect(line).toStartWith("trial.json at options.type: ")
    expect(line).toContain("reserved word in Rust")
    expect(line).not.toContain("Dart")
  })

  test("for is reserved in all three", () => {
    expect(only(option("for"))).toContain("reserved word in JavaScript, Dart and Rust")
  })

  test("default is reserved as a value of an option, in JavaScript and Dart", () => {
    const line = only(refusalsOf((c) => (c.options.tone = { type: "enum", values: ["default", "muted"] })))
    expect(line).toStartWith("trial.json at options.tone.values[0]: ")
    expect(line).toContain("reserved word in JavaScript and Dart")
    expect(line).not.toContain("Rust")
  })

  test("box is reserved as a part, in Rust", () => {
    const line = only(refusalsOf((c) => (c.parts.box = { size: 4 })))
    expect(line).toStartWith("trial.json at parts.box: ")
    expect(line).toContain("reserved word in Rust")
  })

  test("a name counts only for the platforms where it exists", () => {
    expect(option("type", { only: ["web"] })).toEqual([])
    expect(only(option("default", { only: ["flutter", "egui"] }))).toEndWith("reserved word in Dart")
    // "Not built yet." is a platform that comes. With a reason of its own it never does.
    const box = (c: Loose) => (c.parts.box = { size: 4 })
    expect(refusalsOf((c) => (box(c), (c.platforms.egui = "egui has no such thing.")))).toEqual([])
    expect(only(refusalsOf((c) => (box(c), (c.platforms.egui = true))))).toContain("Rust")
  })

  test("a field and a kind of entry are names of options too", () => {
    expect(only(refusalsOf((c) => (c.options.items.entries.check.match = { type: "string" })))).toStartWith(
      "trial.json at options.items.entries.check.match: ",
    )
    expect(only(refusalsOf((c) => (c.options.items.entries.move = {})))).toContain("Rust")
  })
})

describe("the contrast in a contract", () => {
  test("a text below 4.5 names its part, the branch, the mode and the contrast", () => {
    // #7e7e7e on the card #f5f5f5 has 3.72, and #7a7a7a on #1c1c1c has 3.97: the lower of page and card.
    const lines = refusalsOf((c) => (c.parts.label.color.variant.ghost = "{color.outline}"))
    expect(lines).toHaveLength(2)
    expect(lines[0]).toStartWith("trial.json at parts.label.color: ")
    for (const part of ["control", "variant ghost", "light", "3.72", "4.5"]) expect(lines[0]).toContain(part)
    for (const part of ["control", "variant ghost", "dark", "3.97", "4.5"]) expect(lines[1]).toContain(part)
  })

  test("a colour with alpha is laid over what is below it, in the same state, on the page and on a card", () => {
    // mutedForeground on card under pressed has 4.49 in light and 4.44 in dark, on the page 4.75 and 4.84.
    const pressed = (color: Loose) =>
      refusalsOf((c) => {
        c.parts.control.fill.variant.ghost = { state: { rest: "none", pressed: "{color.pressed}" } }
        c.parts.label.color.variant.ghost = color
      })
    const lines = pressed("{color.mutedForeground}")
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain("state pressed")
    expect(lines[0]).toContain("4.49")
    expect(lines[1]).toContain("4.44")
    expect(pressed({ state: { rest: "{color.mutedForeground}", pressed: "{color.foreground}" } })).toEqual([])
  })

  test("two states that hold at once are measured together", () => {
    const lines = refusalsOf((c) => {
      c.parts.control.fill = { state: { rest: "{color.background}", error: "{color.foreground}" } }
      c.parts.label.color = {
        state: { rest: "{color.foreground}", hover: "{color.foreground}", error: "{color.background}" },
      }
      // Under the pointer the label keeps its colour, and the fill of the error does not.
      c.parts.icon = {
        on: "control",
        color: { state: { rest: "{color.primary.on}", hover: "{color.foreground}" } },
      }
    })
    expect(lines.some((line) => line.includes("parts.icon.color") && line.includes("hover and error"))).toBe(
      true,
    )
  })

  test("of several states that hold, the last one that a map names wins", () => {
    // Held down is also under the pointer. The fill of hover would hide the text of pressed.
    const lines = refusalsOf((c) => {
      c.parts.control.fill = {
        state: { hover: "{color.background}", rest: "{color.background}", pressed: "{color.foreground}" },
      }
      c.parts.label.color = { state: { rest: "{color.foreground}", pressed: "{color.background}" } }
    })
    expect(lines).toEqual([])
  })

  test("a part with an on and no text needs 3 on its fill or on its line", () => {
    const track = (look: Loose) => refusalsOf((c) => (c.parts.track = { on: "page", ...look }))
    const lines = track({ fill: "{color.border}", line: "{color.card}" })
    expect(lines).toHaveLength(2)
    expect(lines[0]).toStartWith("trial.json at parts.track: ")
    for (const part of ["page", "light", "3:1"]) expect(lines[0]).toContain(part)
    expect(lines[1]).toContain("dark")
    expect(track({ fill: "{color.border}", line: "{color.outline}" })).toEqual([])
    expect(track({ fill: "{color.outline}" })).toEqual([])
  })

  test("a part without an on is not measured, and neither is one that a text stands on", () => {
    expect(refusalsOf((c) => (c.parts.line = { fill: "{color.border}" }))).toEqual([])
    expect(
      refusalsOf((c) => {
        c.parts.frame = { on: "page", line: "{color.border}" }
        c.parts.inner = { on: "frame", color: "{color.foreground}" }
      }),
    ).toEqual([])
  })

  test("a value that a branch leaves out, and what is disabled, is not measured", () => {
    expect(refusalsOf((c) => delete c.parts.label.color.variant.ghost)).toEqual([])
    expect(
      refusalsOf((c) => (c.parts.track = { on: "page", fill: { pressed: { true: "{color.outline}" } } })),
    ).toEqual([])
    expect(
      refusalsOf((c) => {
        c.parts.label.color.variant.ghost = {
          state: { rest: "{color.foreground}", disabled: "{color.outline}" },
        }
      }),
    ).toEqual([])
  })

  test("a text stands on the fill of its own part where it has one", () => {
    const badge = (color: string) =>
      refusalsOf((c) => (c.parts.badge = { on: "page", fill: "{color.primary.fill}", color }))
    expect(badge("{color.primary.on}")).toEqual([])
    expect(badge("{color.foreground}").length).toBeGreaterThan(0)
  })

  const TONE = { type: "enum", values: ["calm", "loud"], required: true }
  const PAGE = "{color.background}"
  /** A fill along `tone`, on which `primary.on` can be read while there is a tone. */
  const TONED = { tone: { calm: "{color.primary.fill}", loud: "{color.primary.fill}" } }
  const listOf = (entries: Loose) => ({ type: "list", entries })

  test("a text of one entry is measured where the fill below runs along a field of another", () => {
    const text = (color: string) =>
      refusalsOf((c) => {
        c.options.items.entries.check.tone = TONE
        c.parts.highlight = { fill: { tone: { calm: PAGE, loud: PAGE } } }
        c.parts.text = { on: "highlight", color: { entry: { action: color, check: "{color.foreground}" } } }
      })
    const lines = text("{color.outline}")
    expect(lines).toHaveLength(2)
    expect(lines[0]).toStartWith("trial.json at parts.text.color: in light, with entry action, tone unset, ")
    expect(lines[0]).toContain("3.72")
    expect(lines[1]).toContain("3.97")
    expect(text("{color.foreground}")).toEqual([])
  })

  test("a text that names no entry is measured for the kinds without the field of the fill, too", () => {
    const text = (color: Loose) =>
      refusalsOf((c) => {
        c.options.items.entries.check.tone = TONE
        c.parts.highlight = { fill: TONED }
        c.parts.text = { on: "highlight", color }
      })
    const lines = text("{color.primary.on}")
    expect(lines).toHaveLength(2)
    // White on the page has 1.02 in light, black has 1.14 in dark.
    expect(lines[0]).toContain("with entry action, tone unset")
    expect(lines[0]).toContain("1.02")
    expect(lines[1]).toContain("1.14")
    // A contract can say for which kind or for which tone the text is.
    expect(text({ entry: { check: "{color.primary.on}" } })).toEqual([])
    expect(text({ tone: { calm: "{color.primary.on}", loud: "{color.primary.on}" } })).toEqual([])
  })

  test("a field counts only for the kind that has it, not for another kind of the same name", () => {
    const lines = refusalsOf((c) => {
      c.options.first = listOf({ item: { tone: TONE } })
      c.options.second = listOf({ item: {} })
      c.parts.highlight = { fill: TONED }
      c.parts.text = { on: "highlight", color: { entry: { item: "{color.primary.on}" } } }
    })
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain("entry item, tone unset")
  })

  test("a field of the rows inside an entry does not hide that the entry itself has none", () => {
    const lines = refusalsOf((c) => {
      c.options.headings = listOf({ heading: { rows: listOf({ line: { tone: TONE } }) } })
      c.parts.highlight = { fill: TONED }
      c.parts.text = { on: "highlight", color: { entry: { heading: "{color.primary.on}" } } }
    })
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain("entry heading, tone unset")
  })

  test("the rows inside an entry stand in the fields of that entry", () => {
    const text = (color: string) =>
      refusalsOf((c) => {
        c.options.headings = listOf({ heading: { tone: TONE, rows: listOf({ line: {} }) } })
        c.parts.highlight = { fill: { tone: { calm: PAGE, loud: "{color.foreground}" } } }
        c.parts.text = { on: "highlight", color: { entry: { line: color } } }
      })
    expect(text("{color.foreground}")).toHaveLength(2)
    expect(text("{color.foreground}")[0]).toContain("entry line, tone loud")
  })

  test("the rows of a borrowed list stand in the fields of the entry around them, too", () => {
    const text = (color: string) =>
      refusalsOf((c) => {
        const heading = { tone: TONE, rows: { type: "list", entries: "items" } }
        c.options.items.entries = { line: {}, heading }
        c.parts.row = {}
        c.parts.highlight = { fill: { tone: { calm: PAGE, loud: "{color.foreground}" } } }
        c.parts.text = { on: "highlight", color: { entry: { line: color } } }
      })
    expect(text("{color.foreground}")).toHaveLength(2)
    expect(text("{color.foreground}")[0]).toContain("entry line, tone loud")
  })

  test("the values that two kinds give to one field are not mixed", () => {
    const lines = refusalsOf((c) => {
      const { action, check } = c.options.items.entries
      check.tone = TONE
      action.tone = { type: "enum", values: ["calm", "dark"] }
      c.parts.highlight = { fill: { tone: { calm: PAGE, loud: PAGE, dark: "{color.foreground}" } } }
      c.parts.text = {
        on: "highlight",
        color: {
          entry: {
            action: { tone: { calm: "{color.foreground}", dark: PAGE } },
            check: "{color.foreground}",
          },
        },
      }
    })
    expect(lines).toEqual([])
  })

  test("an option that can be without a value is measured without one", () => {
    const text = (rest: Loose) =>
      refusalsOf((c) => {
        c.options.tone = { type: "enum", values: ["calm", "loud"], ...rest }
        c.parts.highlight = { fill: TONED }
        c.parts.text = { on: "highlight", color: "{color.primary.on}" }
      })
    expect(text({})).toHaveLength(2)
    expect(text({})[0]).toContain("with tone unset")
    expect(text({ required: true })).toEqual([])
    expect(text({ default: "calm" })).toEqual([])
    // On a platform without the option, no value of it holds.
    expect(text({ default: "calm", only: ["web"] })).toHaveLength(2)
  })

  test("a text is measured at its opacity", () => {
    const note = (opacity: Loose) =>
      refusalsOf((c) => (c.parts.note = { color: "{color.foreground}", opacity }))
    // Half of 11 and 245 is 128, which has 3.62 on 245. In dark the text keeps 4.74.
    const line = only(note(0.5))
    expect(line).toStartWith("trial.json at parts.note.color: in light, ")
    expect(line).toContain("3.62")
    expect(line).toContain("opacity")
    expect(only(note("{opacity.disabled}"))).toContain("3.62")
    expect(only(note({ state: { rest: 1, loading: 0.5 } }))).toContain("state loading")
    expect(note({ state: { rest: 1, disabled: "{opacity.disabled}" } })).toEqual([])
    // What is not drawn is not measured.
    expect(note(0)).toEqual([])
  })

  test("a text is measured with the opacity of what it stands on, whether it fades with it or not", () => {
    const note = (opacity: Loose, fill: string, color: string) =>
      refusalsOf((c) => {
        c.parts.panel = { fill, opacity }
        c.parts.note = { on: "panel", color }
      })
    // White fades with the dark panel to 3.42 in light, and dark text with a pale panel to 3.55.
    expect(only(note(0.5, "{color.primary.fill}", "{color.primary.on}"))).toContain("3.42")
    expect(only(note(0.5, "{color.card}", "{color.foreground}"))).toContain("3.55")
    expect(note(1, "{color.primary.fill}", "{color.primary.on}")).toEqual([])
    // The text can stand there while what is behind it is not drawn.
    expect(note(0, "{color.primary.fill}", "{color.primary.on}")).toHaveLength(2)
    expect(note(0, "{color.primary.fill}", "{color.foreground}")).toEqual([])
  })

  test("a fill and a line are measured at the opacity of their part", () => {
    const track = (opacity: number) =>
      refusalsOf((c) => (c.parts.track = { on: "page", fill: "{color.outline}", opacity }))
    expect(track(1)).toEqual([])
    expect(track(0.5)).toHaveLength(2)
  })

  test("parts that stand on each other in a circle are refused", () => {
    expect(only(refusalsOf((c) => (c.parts.control.on = "label")))).toContain("circle")
  })
})

describe("the examples of a gallery", () => {
  test("are sound with options, a fixture, steps, a window and a mark for what moves", () => {
    expect(
      refusalsOfExamples(
        { name: "plain", with: { label: "Save" } },
        {
          name: "held-down",
          with: { label: "Save" },
          fixture: "pair",
          do: [{ hover: "control" }, { hold: { part: "control", ms: 500 } }],
          window: { width: 639, height: 400 },
          textScale: 2,
          moves: true,
          only: ["web"],
        },
      ),
    ).toEqual([])
  })

  test("an unknown option is refused with the example", () => {
    const line = only(refusalsOfExamples({ name: "plain" }, { name: "small", with: { sizze: "sm" } }))
    expect(line).toContain('example "small"')
    expect(line).toContain("there is no option sizze")
    expect(only(refusalsOfExamples({ name: "small", do: [{ set: { sizze: "sm" } }] }))).toContain(
      "there is no option sizze",
    )
  })

  test("an unknown fixture is refused with the example", () => {
    const line = only(refusalsOfExamples({ name: "beside", fixture: "trio" }))
    expect(line).toContain('example "beside"')
    expect(line).toContain("there is no fixture trio")
  })

  test("a step that the schema does not know is refused with the example", () => {
    const line = only(
      refusalsOfExamples({ name: "turned", do: [{ hover: "control" }, { swipe: "control" }] }),
    )
    expect(line).toContain('example "turned"')
    expect(line).toContain("do[1].swipe")
    expect(line).toContain('"hover"')
  })

  test("two examples of one name for the same platform are refused, and for two platforms they are not", () => {
    const line = only(refusalsOfExamples({ name: "open" }, { name: "open", only: ["flutter"] }))
    expect(line).toContain('example "open"')
    expect(line).toContain("flutter")
    expect(
      refusalsOfExamples({ name: "open", only: ["web", "egui"] }, { name: "open", only: ["flutter"] }),
    ).toEqual([])
  })

  test("a name is in lower case with hyphens, and an unknown part in a step is refused", () => {
    expect(only(refusalsOfExamples({ name: "Held Down" }))).toContain("examples[0]")
    expect(only(refusalsOfExamples({ name: "held", do: [{ press: "contrl" }] }))).toContain("no part contrl")
  })

  test("an option that exists on the web only stands in an example for the web only", () => {
    const button = readContracts().find((contract) => contract.name === "Button")!
    expect(button).toBeDefined()
    const refused = (rest: Loose) =>
      readDesignWith("gallery/button.json", {
        examples: [{ name: "a", with: { label: "A", href: "#" }, ...rest }],
      })
    expect(only(refused({}))).toContain("href")
    expect(refused({ only: ["web"] })).toEqual([])
  })
})

/** design/ with one file written over, as the reader refuses it. */
const readDesignWith = (path: string, content: unknown): string[] =>
  withDesign((place) => {
    writeFileSync(join(place, path), typeof content === "string" ? content : JSON.stringify(content))
    return readDesign(place).refusals.map(({ place: at, reason }) => `${at}: ${reason}`)
  })

describe("the contracts of design/components/", () => {
  const button = () =>
    JSON.parse(readFileSync(join(DESIGN_ROOT, "components", "button.json"), "utf8")) as Loose

  test("the approved Button and Switch pass, with every platform on", () => {
    const approved = join(import.meta.dir, "..", "..", "docs/specs/2026-12-26-ui-kit-foundation/contracts")
    for (const name of ["button", "switch"]) {
      const raw = JSON.parse(readFileSync(join(approved, "components", `${name}.json`), "utf8")) as unknown
      expect(readContract(raw, { place: `${name}.json` }).refusals).toEqual([])
    }
  })

  test("readContracts gives every contract, in the order of the names", () => {
    expect(readContracts().map((contract) => contract.name)).toEqual(
      expect.arrayContaining(["Button", "Spinner", "Switch"]),
    )
    const names = readContracts().map((contract) => contract.name)
    expect(names).toEqual([...names].sort())
  })

  test("readContracts throws what it refuses, so that no writer gets a broken contract", () => {
    const place = mkdtempSync(join(tmpdir(), "pickman-design-"))
    try {
      cpSync(DESIGN_ROOT, place, { recursive: true })
      const broken = button()
      broken.use = 5
      writeFileSync(join(place, "components", "button.json"), JSON.stringify(broken))
      expect(() => readContracts(place)).toThrow("design/components/button.json at use: ")
    } finally {
      rmSync(place, { recursive: true, force: true })
    }
  })

  test("a file has the name of its component, and the component is one of the 26", () => {
    expect(only(readDesignWith("components/knob.json", { ...button(), name: "Knob" }))).toStartWith(
      "design/components/knob.json at name: there is no component Knob",
    )
    expect(only(readDesignWith("components/toggle.json", button()))).toStartWith(
      "design/components/toggle.json at name: ",
    )
  })

  test("a file that is no JSON is refused by its name", () => {
    expect(readDesignWith("components/button.json", "{ nothing").join("\n")).toContain(
      "design/components/button.json: ",
    )
  })

  test("a gallery file without a contract is refused", () => {
    // One day Toggle has a contract, so this looks at a design folder without it.
    const refused = withDesign((place) => {
      rmSync(join(place, "components", "toggle.json"), { force: true })
      writeFileSync(join(place, "gallery", "toggle.json"), JSON.stringify({ examples: [{ name: "plain" }] }))
      return readDesign(place).refusals.map(({ place: at }) => at)
    })
    expect(refused).toEqual(["design/gallery/toggle.json"])
  })
})
