import { describe, expect, test } from "bun:test"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { DESIGN_ROOT } from "../generate/tokens"
import { readContract, readContracts, readDesign } from "./read"
import { refusalsOf, refusalsOfExamples, type Loose } from "./test/trial"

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
    expect(only(press("later.panel", "pair"))).toContain("the contract of Tabs is not there")
    expect(refusalsOf((c) => (c.cases[0].fixture = "pair"))).toEqual([])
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
function readDesignWith(path: string, content: unknown): string[] {
  const place = mkdtempSync(join(tmpdir(), "pickman-design-"))
  try {
    cpSync(DESIGN_ROOT, place, { recursive: true })
    writeFileSync(join(place, path), typeof content === "string" ? content : JSON.stringify(content))
    return readDesign(place).refusals.map(({ place: at, reason }) => `${at}: ${reason}`)
  } finally {
    rmSync(place, { recursive: true, force: true })
  }
}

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
    expect(only(readDesignWith("gallery/toggle.json", { examples: [{ name: "plain" }] }))).toStartWith(
      "design/gallery/toggle.json: ",
    )
  })
})
