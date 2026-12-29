import { describe, expect, test } from "bun:test"

import springVectors from "../../../../design/vectors/springs.json"
import { springAt, transitionAt, type MotionStart, type Spring, type Timed } from "./spring"

const press: Spring = { stiffness: 500, damping: 30, mass: 0.6 }
const glide: Spring = { stiffness: 360, damping: 32, mass: 0.6 }
const critical: Spring = { stiffness: 100, damping: 20, mass: 1 }

/** One spring for each form of the solution: damping below, above and at the critical one. */
const forms = { press, glide, critical }

const fromRest: MotionStart = { position: 0, target: 1, speed: 0 }

/** What a position measured over 0.02 ms says about the speed, per second. */
const slope = (positionAt: (ms: number) => number, ms: number) =>
  (positionAt(ms + 0.01) - positionAt(ms - 0.01)) / 0.00002

describe("springAt against design/vectors/springs.json", () => {
  for (const kase of springVectors.cases) {
    const start = { position: 0, target: 1, speed: kase.velocity }

    test(`${kase.name} from speed ${kase.velocity}: the positions`, () => {
      const tooFarApart = springVectors.timesMs.flatMap((ms, index) => {
        const { position } = springAt(kase, start, ms)
        const wanted = kase.positions[index]!
        return Math.abs(position - wanted) <= springVectors.tolerance
          ? []
          : [`after ${ms} ms: ${position} against ${wanted}`]
      })
      expect(tooFarApart).toEqual([])
    })

    test(`${kase.name} from speed ${kase.velocity}: settledMs`, () => {
      // As the file defines it: from this millisecond on, the distance to 1 stays at or below 0.01.
      let settledMs = 0
      for (let ms = 0; ms < 3000; ms++) {
        if (Math.abs(springAt(kase, start, ms).position - 1) > 0.01) settledMs = ms + 1
      }
      expect(Math.abs(settledMs - kase.settledMs)).toBeLessThanOrEqual(1)
    })
  }

  test("every case of the file is covered", () => {
    expect(springVectors.cases.length).toBe(18)
  })
})

describe("a spring that gets a new target after 100 ms", () => {
  for (const [name, spring] of Object.entries(forms)) {
    test(`${name} keeps its position and its speed`, () => {
      const before = springAt(spring, fromRest, 100)
      expect(before.speed).toBeGreaterThan(1)
      const after = springAt(spring, { position: before.position, target: 3, speed: before.speed }, 0)
      expect(after.position).toBeCloseTo(before.position, 12)
      expect(after.speed).toBeCloseTo(before.speed, 12)
    })

    test(`${name} says the speed at which its position really changes`, () => {
      const measured = slope((ms) => springAt(spring, fromRest, ms).position, 100)
      expect(measured).toBeGreaterThan(1)
      expect(springAt(spring, fromRest, 100).speed).toBeCloseTo(measured, 4)
    })
  }
})

describe("a spring in steps", () => {
  for (const [name, spring] of Object.entries(forms)) {
    test(`${name} is at the same place after one step of 250 ms and after 250 steps of 1 ms`, () => {
      let state = springAt(spring, fromRest, 1)
      for (let step = 1; step < 250; step++) {
        state = springAt(spring, { position: state.position, target: 1, speed: state.speed }, 1)
      }
      expect(state.position).toBeGreaterThan(0.5)
      const once = springAt(spring, fromRest, 250)
      expect(Math.abs(state.position - once.position)).toBeLessThanOrEqual(0.0001)
    })
  }
})

describe("the end of a spring", () => {
  test("press passes its target and has not settled there", () => {
    const state = springAt(press, fromRest, 200)
    expect(state.position).toBeGreaterThan(1)
    expect(state.settled).toBe(false)
  })

  test("a spring that crosses its target at speed has not settled", () => {
    const state = springAt(press, { position: 1, target: 1, speed: 8 }, 0)
    expect(state.position).toBeCloseTo(1, 12)
    expect(state.speed).toBeCloseTo(8, 12)
    expect(state.settled).toBe(false)
  })

  for (const [name, spring] of Object.entries(forms)) {
    test(`${name} is exactly at its target after a very long time, and rests`, () => {
      const start = { position: 0.1, target: 0.7, speed: 8 }
      for (const ms of [10_000, 1e9]) {
        expect(springAt(spring, start, ms)).toEqual({ position: 0.7, speed: 0, settled: true })
      }
    })
  }

  test("a time before the start is the start", () => {
    const state = springAt(glide, { position: 0.2, target: 1, speed: 3 }, -50)
    expect(state.position).toBeCloseTo(0.2, 12)
    expect(state.speed).toBeCloseTo(3, 12)
  })
})

describe("transitionAt", () => {
  const start: MotionStart = { position: 10, target: 30, speed: 0 }
  const timed: Timed = { duration: 200, curve: [0.4, 0, 0.2, 1] }

  test("with a spring it answers as springAt does", () => {
    const answer = transitionAt(press, start, 60)
    expect(answer).toEqual(springAt(press, start, 60))
    expect(answer.position).toBeGreaterThan(11)
  })

  test("with a duration it stands where the curve is at that share", () => {
    // curves.json: standard is at 0.236587 after a quarter and at 0.775561 after a half.
    expect(transitionAt(timed, start, 50).position).toBeCloseTo(10 + 20 * 0.236587, 3)
    expect(transitionAt(timed, start, 100).position).toBeCloseTo(10 + 20 * 0.775561, 3)
  })

  test("with a duration it says the speed at which its position really changes", () => {
    const measured = slope((ms) => transitionAt(timed, start, ms).position, 80)
    expect(measured).toBeGreaterThan(1)
    expect(transitionAt(timed, start, 80).speed).toBeCloseTo(measured, 2)
  })

  test("with a duration it settles when the duration is over, not before", () => {
    expect(transitionAt(timed, start, 199).settled).toBe(false)
    expect(transitionAt(timed, start, 200)).toEqual({ position: 30, speed: 0, settled: true })
    expect(transitionAt(timed, start, 1e9)).toEqual({ position: 30, speed: 0, settled: true })
  })

  test("a duration of 0 answers with the target", () => {
    const at = transitionAt({ duration: 0, curve: timed.curve }, start, 0)
    expect(at).toEqual({ position: 30, speed: 0, settled: true })
  })

  test("a duration of 0 answers with the target also at a time before the start", () => {
    const at = transitionAt({ duration: 0, curve: timed.curve }, start, -3)
    expect(at).toEqual({ position: 30, speed: 0, settled: true })
  })
})
