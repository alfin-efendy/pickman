import { describe, expect, test } from "bun:test"

import { nextInGroup } from "./group"

type Name = "a" | "b" | "c" | "d"

/** A group in which the entries of `off` are disabled. */
function group(off = "") {
  const entries = (["a", "b", "c", "d"] as Name[]).map((value) => ({ value, disabled: off.includes(value) }))
  const of = (name: Name | undefined) => entries.find(({ value }) => value === name)
  return (
    from: Name | undefined,
    key: string,
    options: { direction: "row" | "column" | "both"; loop: boolean },
  ) => nextInGroup(entries, of(from), key, options)?.value
}

const WAYS = [
  { direction: "row", back: "ArrowLeft", on: "ArrowRight", other: ["ArrowUp", "ArrowDown"] },
  { direction: "column", back: "ArrowUp", on: "ArrowDown", other: ["ArrowLeft", "ArrowRight"] },
] as const

for (const { direction, back, on, other } of WAYS)
  describe(`a group in a ${direction}`, () => {
    for (const loop of [true, false]) {
      const options = { direction, loop }

      describe(loop ? "with loop" : "without loop", () => {
        test("goes to the entry beside it", () => {
          expect(group()("b", on, options)).toBe("c")
          expect(group()("b", back, options)).toBe("a")
        })

        test(loop ? "goes round at both ends" : "stops at both ends", () => {
          expect(group()("d", on, options)).toBe(loop ? "a" : undefined)
          expect(group()("a", back, options)).toBe(loop ? "d" : undefined)
        })

        test("skips what is disabled, also at the ends", () => {
          expect(group("bc")("a", on, options)).toBe("d")
          expect(group("bc")("d", back, options)).toBe("a")
          expect(group("ad")("c", on, options)).toBe(loop ? "b" : undefined)
          expect(group("ad")("b", back, options)).toBe(loop ? "c" : undefined)
        })

        test("goes with Home and End to the first and the last that is not disabled", () => {
          expect(group()("c", "Home", options)).toBe("a")
          expect(group()("b", "End", options)).toBe("d")
          expect(group("ad")("c", "Home", options)).toBe("b")
          expect(group("ad")("b", "End", options)).toBe("c")
        })

        test("goes nowhere when all are disabled, and with any other key", () => {
          for (const key of [on, back, "Home", "End"])
            expect(group("abcd")("a", key, options)).toBeUndefined()
          for (const key of [...other, "Tab", "a", " "]) expect(group()("b", key, options)).toBeUndefined()
        })

        test("begins at an end while no entry is active", () => {
          expect(group("a")(undefined, on, options)).toBe("b")
          expect(group("d")(undefined, back, options)).toBe("c")
        })
      })
    }
  })

test("a group in both directions takes all four arrow keys", () => {
  const options = { direction: "both", loop: true } as const
  for (const key of ["ArrowRight", "ArrowDown"]) expect(group()("d", key, options)).toBe("a")
  for (const key of ["ArrowLeft", "ArrowUp"]) expect(group()("a", key, options)).toBe("d")
})

test("one entry alone leads to itself with loop, and an empty group to nothing", () => {
  const [one] = [{ value: "a", disabled: false }]
  expect(nextInGroup([one!], one, "ArrowRight", { direction: "row", loop: true })).toBe(one!)
  expect(nextInGroup([one!], one, "ArrowRight", { direction: "row", loop: false })).toBeUndefined()
  expect(nextInGroup([], undefined, "Home", { direction: "row", loop: true })).toBeUndefined()
})
