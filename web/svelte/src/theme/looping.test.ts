import { describe, expect, test } from "bun:test"

import { curves } from "../tokens/values"
import { clockOfATest } from "./clock-of-a-test"
import { Looping } from "./looping"

/** The pulse of a Spinner, read all the time, as an element on the page reads it. */
function pulse(options: { reduced?: boolean; keep?: boolean } = {}) {
  const settings = { reduced: options.reduced ?? false }
  const time = clockOfATest()
  // Outside a component nothing of Svelte runs, so this stands in for its createSubscriber: it
  // starts with the first reader, and stops when the test says that the last one has gone.
  let stop: (() => void) | void
  const watch = (start: (update: () => void) => (() => void) | void) => () => {
    stop ??= start(() => {})
  }
  const loop = new Looping(
    [1, 0.4, 1],
    1400,
    curves.inOut,
    options.keep ?? false,
    () => settings.reduced,
    time.clock,
    watch,
  )
  void loop.value
  const leave = () => {
    stop?.()
    stop = undefined
  }
  return { loop, time, settings, leave }
}

describe("a loop through 1, 0.4 and 1 over 1400 ms", () => {
  test("is at 1, 0.4 and 1 after 0, 700 and 1400 ms, and begins again", () => {
    const { loop, time } = pulse()
    expect(loop.value).toBe(1)
    time.pass(700)
    expect(loop.value).toBeCloseTo(0.4, 6)
    time.pass(700)
    expect(loop.value).toBeCloseTo(1, 6)
    time.pass(700)
    expect(loop.value).toBeCloseTo(0.4, 6)
  })

  test("runs the curve once between two values", () => {
    const { loop, time } = pulse()
    time.pass(350)
    const down = loop.value
    expect(down).toBeGreaterThan(0.4)
    expect(down).toBeLessThan(1)
    // The way back covers the same share of its distance in the same share of its time.
    time.pass(700)
    expect(loop.value).toBeCloseTo(1.4 - down, 6)
    // The curve comes to rest at 0.4, and does not run through it as one curve over both would.
    time.pass(1400 - 1050 + 690)
    expect(loop.value).toBeLessThan(0.401)
  })

  test("rests at the last value under reduced motion, and asks for no frame", () => {
    const { loop, time } = pulse({ reduced: true })
    expect(loop.value).toBe(1)
    expect(time.asked()).toBe(0)
    time.pass(700)
    expect(loop.value).toBe(1)
  })

  test("goes on under reduced motion with keep", () => {
    const { loop, time } = pulse({ reduced: true, keep: true })
    time.pass(700)
    expect(loop.value).toBeCloseTo(0.4, 6)
    expect(time.asked()).toBe(1)
  })

  test("goes to its last value when reduced motion turns on in its middle", () => {
    const { loop, time, settings } = pulse()
    time.pass(700)
    settings.reduced = true
    expect(loop.value).toBe(1)
  })

  test("asks for no frame once nobody reads it, and begins at its start for the next reader", () => {
    const { loop, time, leave } = pulse()
    time.pass(700)
    leave()
    expect(time.asked()).toBe(0)
    expect(loop.value).toBe(1)
    expect(time.asked()).toBe(1)
  })

  test("counts as running from its first reader to its last one", () => {
    const before = Looping.running
    const { leave } = pulse()
    expect(Looping.running).toBe(before + 1)
    leave()
    expect(Looping.running).toBe(before)
  })

  test("does not count as running while it rests", () => {
    const before = Looping.running
    pulse({ reduced: true })
    expect(Looping.running).toBe(before)
  })
})
