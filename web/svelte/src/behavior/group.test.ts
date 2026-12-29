import { describe, expect, test } from "bun:test"

import { nextInGroup } from "./group"

const items = [{ value: "a" }, { value: "b" }, { value: "c" }]
const withDisabled = [{ value: "a" }, { value: "b", disabled: true }, { value: "c" }]
const allDisabled = [
  { value: "a", disabled: true },
  { value: "b", disabled: true },
]

describe("row direction", () => {
  const opts = { direction: "row" as const, loop: true }

  test("ArrowRight goes forward", () => {
    expect(nextInGroup(items, 0, "ArrowRight", opts)).toBe(1)
  })

  test("ArrowLeft goes backward", () => {
    expect(nextInGroup(items, 1, "ArrowLeft", opts)).toBe(0)
  })

  test("ArrowDown does nothing in a row", () => {
    expect(nextInGroup(items, 0, "ArrowDown", opts)).toBeUndefined()
  })

  test("ArrowUp does nothing in a row", () => {
    expect(nextInGroup(items, 0, "ArrowUp", opts)).toBeUndefined()
  })
})

describe("column direction", () => {
  const opts = { direction: "column" as const, loop: true }

  test("ArrowDown goes forward", () => {
    expect(nextInGroup(items, 0, "ArrowDown", opts)).toBe(1)
  })

  test("ArrowUp goes backward", () => {
    expect(nextInGroup(items, 1, "ArrowUp", opts)).toBe(0)
  })

  test("ArrowRight does nothing in a column", () => {
    expect(nextInGroup(items, 0, "ArrowRight", opts)).toBeUndefined()
  })
})

describe("both direction", () => {
  const opts = { direction: "both" as const, loop: true }

  test("ArrowRight goes forward", () => {
    expect(nextInGroup(items, 0, "ArrowRight", opts)).toBe(1)
  })

  test("ArrowDown goes forward", () => {
    expect(nextInGroup(items, 0, "ArrowDown", opts)).toBe(1)
  })

  test("ArrowLeft goes backward", () => {
    expect(nextInGroup(items, 1, "ArrowLeft", opts)).toBe(0)
  })

  test("ArrowUp goes backward", () => {
    expect(nextInGroup(items, 1, "ArrowUp", opts)).toBe(0)
  })
})

describe("loop", () => {
  test("wraps from the last to the first", () => {
    expect(nextInGroup(items, 2, "ArrowRight", { direction: "row", loop: true })).toBe(0)
  })

  test("wraps from the first to the last", () => {
    expect(nextInGroup(items, 0, "ArrowLeft", { direction: "row", loop: true })).toBe(2)
  })

  test("does not wrap without loop", () => {
    expect(nextInGroup(items, 2, "ArrowRight", { direction: "row", loop: false })).toBeUndefined()
  })

  test("does not wrap backward without loop", () => {
    expect(nextInGroup(items, 0, "ArrowLeft", { direction: "row", loop: false })).toBeUndefined()
  })
})

describe("disabled entries", () => {
  test("skips a disabled entry going forward", () => {
    expect(nextInGroup(withDisabled, 0, "ArrowRight", { direction: "row", loop: true })).toBe(2)
  })

  test("skips a disabled entry going backward", () => {
    expect(nextInGroup(withDisabled, 2, "ArrowLeft", { direction: "row", loop: true })).toBe(0)
  })

  test("returns undefined when all are disabled", () => {
    expect(nextInGroup(allDisabled, 0, "ArrowRight", { direction: "row", loop: true })).toBeUndefined()
  })

  test("skips disabled at the boundary without loop", () => {
    const list = [{ value: "a" }, { value: "b", disabled: true }]
    expect(nextInGroup(list, 0, "ArrowRight", { direction: "row", loop: false })).toBeUndefined()
  })
})

describe("Home and End", () => {
  test("Home goes to the first enabled entry", () => {
    expect(nextInGroup(items, 2, "Home", { direction: "row", loop: false })).toBe(0)
  })

  test("End goes to the last enabled entry", () => {
    expect(nextInGroup(items, 0, "End", { direction: "row", loop: false })).toBe(2)
  })

  test("Home skips disabled first entry", () => {
    const list = [{ value: "a", disabled: true }, { value: "b" }, { value: "c" }]
    expect(nextInGroup(list, 2, "Home", { direction: "row", loop: false })).toBe(1)
  })

  test("End skips disabled last entry", () => {
    const list = [{ value: "a" }, { value: "b" }, { value: "c", disabled: true }]
    expect(nextInGroup(list, 0, "End", { direction: "row", loop: false })).toBe(1)
  })

  test("Home returns undefined when all disabled", () => {
    expect(nextInGroup(allDisabled, 0, "Home", { direction: "row", loop: false })).toBeUndefined()
  })
})

describe("edge cases", () => {
  test("returns undefined for empty entries", () => {
    expect(nextInGroup([], 0, "ArrowRight", { direction: "row", loop: true })).toBeUndefined()
  })

  test("returns undefined for out-of-range active", () => {
    expect(nextInGroup(items, -1, "ArrowRight", { direction: "row", loop: true })).toBeUndefined()
    expect(nextInGroup(items, 5, "ArrowRight", { direction: "row", loop: true })).toBeUndefined()
  })

  test("returns undefined for an unrelated key", () => {
    expect(nextInGroup(items, 0, "Tab", { direction: "row", loop: true })).toBeUndefined()
  })

  test("single entry with loop returns itself when it is enabled", () => {
    expect(nextInGroup([{ value: "a" }], 0, "ArrowRight", { direction: "row", loop: true })).toBe(0)
  })

  test("single disabled entry returns undefined", () => {
    expect(
      nextInGroup([{ value: "a", disabled: true }], 0, "ArrowRight", { direction: "row", loop: true }),
    ).toBeUndefined()
  })
})
