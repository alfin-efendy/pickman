import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, sandbox } from "../sandbox"
import type { Versions } from "../types"
import { run } from "./49-rust-sweeps"

afterEach(removeSandboxes)

type Swept = {
  examples: number
  leftOut: number
  failures: { page: string; example: string; fault: string }[]
}

const FINE: Swept = { examples: 11, leftOut: 0, failures: [] }

/** What the check says of what the sweeps wrote, in a copy with or without the gallery of egui. */
const check = (swept: { rest?: Swept; size?: Swept; leaks?: Swept }, gallery = true) =>
  run({
    root: sandbox({
      write: {
        ...(gallery && { "rust/gallery/src/pages/tokens.rs": "", "design/gallery/button.json": "{}" }),
        ...Object.fromEntries(
          Object.entries(swept).map(([name, one]) => [`build/sweeps/egui/${name}.json`, JSON.stringify(one)]),
        ),
      },
      modules: false,
    }),
    versions: {} as Versions,
  })

describe("the check for the sweeps of egui", () => {
  test("says how many examples come to rest, hold at twice the size and leave nothing behind", () => {
    expect(
      check({ rest: { ...FINE, examples: 5, leftOut: 6 }, size: FINE, leaks: { ...FINE, examples: 1 } }),
    ).toEqual({
      failures: [],
      notes: [
        "5 examples of the egui gallery come to rest, and 6 are left out because they move for ever",
        "11 examples of the egui gallery hold at a zoom factor of 2",
        "1 examples of the egui gallery close 200 times without leaving anything behind",
      ],
    })
  })

  test("names the page, the example and the fault, at the file that the example stands in", () => {
    const rest = { page: "button", example: "primary", fault: "something still moves after 10 s" }
    const size = { page: "tokens", example: "colors", fault: 'the text "card" is cut' }
    const leak = { page: "popover", example: "bottom", fault: "egui remembers 212 values" }
    const { failures } = check({
      rest: { ...FINE, failures: [rest] },
      size: { ...FINE, failures: [size] },
      leaks: { ...FINE, failures: [leak] },
    })
    expect(failures).toEqual([
      {
        place: "design/gallery/button.json",
        reason: "in egui, the example primary does not come to rest: something still moves after 10 s",
      },
      {
        place: "rust/gallery/src/pages/tokens.rs",
        reason: 'in egui, the example colors does not hold at a zoom factor of 2: the text "card" is cut',
      },
      {
        place: "rust/gallery/src/pages/popover.rs",
        reason:
          "in egui, the example bottom does not close 200 times without leaving anything behind: egui remembers 212 values",
      },
    ])
  })

  test("fails for a sweep that did not run, or found no example", () => {
    const failure = (file: string) => ({
      place: `build/sweeps/egui/${file}.json`,
      reason: "the sweep of egui did not run over any example",
    })
    expect(check({}).failures).toEqual([failure("rest"), failure("size"), failure("leaks")])
    expect(check({ rest: FINE, size: { ...FINE, examples: 0 }, leaks: FINE }).failures).toEqual([
      failure("size"),
    ])
  })

  test("says nothing where there is no gallery of egui", () => {
    expect(check({}, false)).toEqual({ failures: [], notes: [] })
  })
})
