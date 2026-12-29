import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { DESIGN_ROOT } from "../generate/tokens"
import { readContract } from "./read"
import { validate, type Schema } from "./schema"
import { refusalsOf, type Loose } from "./test/trial"

const schema = JSON.parse(readFileSync(join(DESIGN_ROOT, "component.schema.json"), "utf8")) as Schema
const everyForm = () =>
  JSON.parse(readFileSync(join(import.meta.dir, "test", "every-form.json"), "utf8")) as Loose

/** The keywords that say something to a reader and forbid nothing. */
const WORDS = ["$schema", "$id", "$defs", "title", "description"]

const MAPS = ["properties", "$defs"]
const LISTS = ["allOf", "oneOf", "prefixItems"]
const SINGLES = ["additionalProperties", "propertyNames", "items", "not", "if", "then", "else"]

/** Every schema inside a schema, with the way to it. */
function schemasIn(node: Loose, at = "#"): { at: string; node: Loose }[] {
  if (typeof node !== "object" || node === null) return []
  const below = (key: string, inner: Loose) => schemasIn(inner, `${at}/${key}`)
  return [
    { at, node },
    ...MAPS.flatMap((key) =>
      Object.entries(node[key] ?? {}).flatMap(([name, inner]) => below(`${key}/${name}`, inner)),
    ),
    ...LISTS.flatMap((key) =>
      ((node[key] ?? []) as Loose[]).flatMap((inner, index) => below(`${key}/${index}`, inner)),
    ),
    ...SINGLES.flatMap((key) => below(key, node[key])),
  ]
}

/** One contract that breaks each keyword: what is changed, where the reader sees it, what it expected. */
const BROKEN: Record<string, { change: (contract: Loose) => void; at: string; expected: string }> = {
  $ref: {
    change: (c) => (c.options.label.only = ["ios"]),
    at: "options.label.only[0]",
    expected: '"flutter"',
  },
  additionalProperties: { change: (c) => (c.colour = "red"), at: "colour", expected: '"platforms"' },
  allOf: {
    change: (c) => (c.parts.page = {}),
    at: "parts.page",
    expected: 'anything but "page"',
  },
  const: { change: (c) => (c.cases[0].motion = "slow"), at: "cases[0].motion", expected: '"reduced"' },
  else: {
    change: (c) => (c.options.pressed.entries = "items"),
    at: "options.pressed",
    expected: 'anything but the key "entries"',
  },
  enum: { change: (c) => (c.options.label.type = "text"), at: "options.label.type", expected: '"string"' },
  exclusiveMinimum: {
    change: (c) => (c.cases[0].textScale = 0),
    at: "cases[0].textScale",
    expected: "a number above 0",
  },
  if: {
    change: (c) => delete c.options.variant.values,
    at: "options.variant",
    expected: 'the key "values"',
  },
  items: { change: (c) => (c.wording = ["Fine.", 5]), at: "wording[1]", expected: "a text" },
  maxItems: {
    change: (c) => (c.cases[0].expect.events = [["onPress", 1, 2]]),
    at: "cases[0].expect.events[0]",
    expected: "at most 2",
  },
  maxProperties: {
    change: (c) => (c.parts.row.gap = { variant: { primary: 1 }, pressed: { true: 2 } }),
    at: "parts.row.gap",
    expected: "at most 1 key",
  },
  maximum: {
    change: (c) =>
      (c.motion[0] = { what: "row.x", when: "x", follows: "row.y", values: [0, 1], at: [0, 1.5] }),
    at: "motion[0].at[1]",
    expected: "at most 1",
  },
  minItems: { change: (c) => (c.cases = []), at: "cases", expected: "at least 1" },
  minLength: { change: (c) => (c.platforms.web = ""), at: "platforms.web", expected: "at least 1 character" },
  minProperties: {
    change: (c) => (c.cases[0].expect = {}),
    at: "cases[0].expect",
    expected: "at least 1 key",
  },
  minimum: {
    change: (c) =>
      (c.motion[0] = { what: "row.x", when: "x", follows: "row.y", values: [0, 1], at: [-0.5, 1] }),
    at: "motion[0].at[0]",
    expected: "at least 0",
  },
  not: {
    change: (c) => (c.options.state = { type: "string" }),
    at: "options.state",
    expected: 'anything but one of "choice", "state"',
  },
  oneOf: { change: (c) => delete c.motion[0].spring, at: "motion[0]", expected: 'the key "spring"' },
  pattern: { change: (c) => (c.name = "trial"), at: "name", expected: "^[A-Z][A-Za-z]+$" },
  prefixItems: {
    change: (c) => (c.cases[0].expect.place = [["label", "near", "control"]]),
    at: "cases[0].expect.place[0][1]",
    expected: '"below"',
  },
  properties: {
    change: (c) => (c.numbers = { wait: { value: "4", about: "A wait." } }),
    at: "numbers.wait.value",
    expected: "a number",
  },
  propertyNames: {
    change: (c) => (c.fixtures.Pair = { about: "", uses: {} }),
    at: "fixtures.Pair",
    expected: "^[a-z][a-z0-9-]*$",
  },
  required: { change: (c) => delete c.use, at: "", expected: 'the key "use"' },
  then: { change: (c) => delete c.options.items.entries, at: "options.items", expected: 'the key "entries"' },
  type: { change: (c) => (c.use = 5), at: "use", expected: "a text" },
}

describe("a contract that breaks the schema", () => {
  test("the trial contract is sound before a test breaks it", () => {
    expect(refusalsOf()).toEqual([])
  })

  for (const [keyword, { change, at, expected }] of Object.entries(BROKEN)) {
    test(`${keyword}: the refusal names the file, the path and what was expected`, () => {
      const place = at === "" ? "trial.json: " : `trial.json at ${at}: `
      const here = refusalsOf(change).filter((line) => line.startsWith(place))
      expect({ keyword, all: refusalsOf(change), here: here.length }).toMatchObject({ here: 1 })
      expect(here[0]).toContain(`expected `)
      expect(here[0]).toContain(expected)
    })
  }

  test("there is one broken contract for each keyword that the schema uses", () => {
    const used = new Set(schemasIn(schema).flatMap(({ node }) => Object.keys(node)))
    expect(Object.keys(BROKEN).sort()).toEqual([...used].filter((keyword) => !WORDS.includes(keyword)).sort())
  })

  test("two times that exclude each other are refused as well as none", () => {
    const lines = refusalsOf((c) => Object.assign(c.motion[0], { duration: 100, curve: "linear" }))
    expect(lines).toHaveLength(1)
    expect(lines[0]).toContain("trial.json at motion[0]: expected only one of")
  })

  test("a fault deep inside a map is named at its own place", () => {
    const lines = refusalsOf(
      (c) => (c.parts.control.fill.variant.primary = { state: { rest: "{color.card}", hover: "red" } }),
    )
    expect(lines).toHaveLength(1)
    expect(lines[0]).toStartWith("trial.json at parts.control.fill.variant.primary.state.hover: ")
    expect(lines[0]).toContain('"none"')
  })

  test("what is no object at all is refused, and nothing breaks down", () => {
    for (const raw of [null, [], "text", 5]) {
      expect(readContract(raw, { place: "trial.json" }).refusals).toHaveLength(1)
    }
  })

  test("a keyword that the reader does not know stops it, so that no rule is passed over", () => {
    expect(() => validate({ type: "number", multipleOf: 2 }, 3)).toThrow("multipleOf")
  })
})

describe("the contract that uses every form", () => {
  test("is sound", () => {
    expect(readContract(everyForm(), { place: "every-form.json" }).refusals).toEqual([])
  })

  test("uses every place of the schema", () => {
    const matched = new Set<unknown>()
    expect(validate(schema, everyForm(), (node) => matched.add(node))).toEqual([])
    const left = schemasIn(schema)
      // What stands in `not` and `if` is asked and need not hold.
      .filter(({ at }) => !/\/(not|if)(\/|$)/.test(at))
      .filter(({ node }) => !matched.has(node))
      .map(({ at }) => at)
    // Two places have two forms and stand only once in a contract. All three platforms are on, so
    // that every writer has something to write; and the name takes the longer form.
    expect(left).toEqual(["#/properties/access/properties/name/oneOf/0", "#/$defs/platform/oneOf/1"])
  })

  test("has every type of option, every axis with its entries, every unit and every end of a movement", () => {
    const text = JSON.stringify(everyForm())
    const enums = (at: string) => schemasIn(schema).find((found) => found.at === at)!.node.enum as string[]
    for (const type of enums("#/$defs/option/properties/type")) expect(text).toContain(`"type":"${type}"`)
    for (const unit of enums("#/properties/numbers/additionalProperties/properties/unit"))
      expect(text).toContain(`"unit":"${unit}"`)
    for (const reduced of enums("#/$defs/motion/properties/reduced"))
      expect(text).toContain(`"reduced":"${reduced}"`)
    for (const axis of [
      "variant",
      "pressed",
      "icon",
      "entry",
      "destructive",
      "choice",
      "state",
      "device",
      "window",
    ])
      expect(text).toContain(`{"${axis}":{`)
  })

  test("has what the writers ask for: pressed as an option and a state, three states on one fill, a list for value", () => {
    const { options, parts, cases } = everyForm()
    expect(options.pressed.type).toBe("boolean")
    const fill = parts.face.fill.pressed
    const four = [
      fill.true.state.rest,
      fill.true.state.pressed,
      fill.false.state.rest,
      fill.false.state.pressed,
    ]
    expect(new Set(four).size).toBe(4)
    expect(Object.keys(parts.control.fill.state)).toEqual(["rest", "hover", "pressed", "disabled"])
    expect(new Set(Object.values(parts.control.fill.state)).size).toBe(4)
    expect(options.value.type).toBe("entry")
    expect(cases[0].do[6].set).toEqual({ multiple: true, value: ["compact"] })
  })
})
