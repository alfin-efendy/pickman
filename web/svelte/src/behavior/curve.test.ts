import { describe, expect, test } from "bun:test"

import curveVectors from "../../../../design/vectors/curves.json"
import { curveAt, type Cubic } from "./curve"

describe("curveAt against design/vectors/curves.json", () => {
  for (const kase of curveVectors.cases) {
    test(kase.name, () => {
      const got = curveVectors.at.map((share) => curveAt(kase.points as unknown as Cubic, share))
      const tooFarApart = curveVectors.at.flatMap((share, index) =>
        Math.abs(got[index]! - kase.values[index]!) <= curveVectors.tolerance
          ? []
          : [`at ${share}: ${got[index]} against ${kase.values[index]}`],
      )
      expect(tooFarApart).toEqual([])
    })
  }

  test("every case of the file is covered", () => {
    expect(curveVectors.cases.map((kase) => kase.name)).toEqual(["out", "standard", "inOut"])
  })
})

describe("curveAt outside the duration", () => {
  const out: Cubic = [0.16, 1, 0.3, 1]

  test("before the start it is exactly 0", () => {
    expect(curveAt(out, -0.5)).toBe(0)
  })

  test("at the end and after it, it is exactly 1", () => {
    expect([curveAt(out, 1), curveAt(out, 1.5)]).toEqual([1, 1])
  })
})
