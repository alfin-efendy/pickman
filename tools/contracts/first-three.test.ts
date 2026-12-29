// What Button, Switch and Spinner hold, beside the approved files and components.md.

import { describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { DESIGN_ROOT } from "../generate/tokens"
import { readDesign } from "./read"
import { branches } from "./value"

const APPROVED = join(import.meta.dir, "..", "..", "docs/specs/2026-12-26-ui-kit-foundation/contracts")

const design = readDesign()
const contract = (name: string) => {
  const found = design.contracts.find((one) => one.name === name)
  if (!found) throw new Error(`no contract ${name}: ${JSON.stringify(design.refusals)}`)
  return found
}
const examples = (name: string) => design.galleries.get(name)?.examples ?? []

describe("Button and Switch", () => {
  for (const file of ["component.schema.json", "components/button.json", "components/switch.json"]) {
    test(`${file} is the approved one, apart from the lines of the platforms`, () => {
      const platforms = (text: string) =>
        text.replace(/^( {4}"(?:web|flutter|egui)": )[^\n]*?(,?)$/gm, "$1…$2")
      expect(platforms(readFileSync(join(DESIGN_ROOT, file), "utf8"))).toBe(
        platforms(readFileSync(join(APPROVED, file), "utf8")),
      )
    })
  }
})

describe("Spinner", () => {
  test("has the options and the sizes of its section", () => {
    const spinner = contract("Spinner")
    expect(Object.keys(spinner.options)).toEqual(["size", "label"])
    expect(spinner.options["size"]).toMatchObject({ type: "enum", values: ["sm", "md", "lg"], default: "md" })
    expect(spinner.options["label"]?.type).toBe("string")
    const sizes = Object.values(spinner.parts).flatMap((part) => (part.size === undefined ? [] : [part.size]))
    expect(sizes.map((size) => branches(size).map(({ axes, end }) => [axes[0]?.entry, end]))).toEqual([
      [
        ["sm", 14],
        ["md", 16],
        ["lg", 24],
      ],
    ])
  })

  test("is a ring at 20% and a quarter of it at full opacity, 2 wide", () => {
    const parts = Object.values(contract("Spinner").parts).filter((part) => part.lineWidth !== undefined)
    expect(parts.map((part) => [part.lineWidth, part.opacity])).toEqual([
      [2, 0.2],
      [2, 1],
    ])
  })

  test("turns once per second, and its pulse is one movement through 1, 0.4 and 1", () => {
    const [turn, pulse, ...more] = contract("Spinner").motion ?? []
    expect(more).toEqual([])
    expect(turn).toMatchObject({
      from: 0,
      to: 360,
      duration: 1000,
      curve: "linear",
      loop: true,
      reduced: "pulse",
    })
    expect(pulse).toMatchObject({
      values: [1, 0.4, 1],
      duration: 1400,
      curve: "{motion.curve.inOut}",
      loop: true,
      reduced: "keep",
    })
  })

  test("is a status that is announced as Loading", () => {
    const { access, cases } = contract("Spinner")
    expect(access).toMatchObject({ role: "status", name: "label" })
    expect(cases).toHaveLength(1)
    expect(cases[0]!.expect).toEqual({ access: { role: "status", name: "Loading" } })
  })
})

describe("the gallery files of the first three", () => {
  test("show every variant and every size", () => {
    for (const name of ["Button", "Switch", "Spinner"]) {
      for (const [option, { type, values }] of Object.entries(contract(name).options)) {
        // type of a Button changes what a form does and nothing that can be seen.
        if (type !== "enum" || option === "type") continue
        const shown = examples(name).map(
          (example) => example.with?.[option] ?? contract(name).options[option]!.default,
        )
        expect({ name, option, left: values!.filter((value) => !shown.includes(value)) }).toEqual({
          name,
          option,
          left: [],
        })
      }
    }
  })

  test("reach hover, focus and pressed with steps, and pressed is held down last", () => {
    const steps = (name: string) => examples(name).map((example) => Object.keys(example.do?.at(-1) ?? {})[0])
    expect(steps("Button")).toEqual(expect.arrayContaining(["hover", "focus", "hold"]))
    expect(steps("Switch")).toEqual(expect.arrayContaining(["focus", "hold"]))
  })

  test("show a disabled form, a long text and what moves for ever", () => {
    for (const name of ["Button", "Switch"])
      expect(examples(name).some((example) => example.with?.["disabled"] === true)).toBe(true)
    expect(examples("Button").some((example) => String(example.with?.["label"]).length > 50)).toBe(true)
    expect(examples("Spinner").every((example) => example.moves)).toBe(true)
    const loading = examples("Button").filter((example) => example.with?.["loading"])
    expect(loading.length).toBeGreaterThan(0)
    expect(loading.every((example) => example.moves)).toBe(true)
  })
})
