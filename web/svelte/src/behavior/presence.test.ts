import { describe, expect, test } from "bun:test"

import { clockOfATest } from "../theme/clock-of-a-test"
import { Moving } from "../theme/moving"
import { curves, durations } from "../tokens/values"
import { Presence, startOf, type Passage } from "./presence"
import { transitionAt } from "./spring"

const out = (duration: number) => ({ duration, curve: curves.out })

/** Those of a Popover. */
const opacity: Passage = {
  opens: { from: 0, to: 1, transition: out(durations.d120) },
  closes: { to: 0, transition: out(durations.d120) },
}
const scale: Passage = {
  opens: { from: 0.94, to: 1, transition: out(durations.d200) },
  closes: { to: 0.97, transition: out(durations.d120) },
}

function begin(isOpen: boolean) {
  const settings = { isOpen, reduced: false }
  const time = clockOfATest()
  const reduced = () => settings.reduced
  const fades = new Moving(startOf(opacity, isOpen), "look", reduced, time.clock)
  const grows = new Moving(startOf(scale, isOpen), "place", reduced, time.clock)
  const presence = new Presence(
    () => settings.isOpen,
    { mover: fades, passage: opacity },
    { mover: grows, passage: scale },
  )
  const set = (isOpen: boolean) => {
    settings.isOpen = isOpen
    presence.follow()
  }
  return { settings, time, fades, grows, presence, set }
}

describe("a presence", () => {
  test("is gone or open from the start, without a movement", () => {
    for (const [isOpen, phase, progress] of [
      [false, "gone", 0],
      [true, "open", 1],
    ] as const) {
      const { presence, time } = begin(isOpen)
      expect([presence.phase, presence.progress, time.asked()]).toEqual([phase, progress, 0])
    }
  })

  test("enters from where the contract says and is open once its last movement has ended", () => {
    const { presence, time, fades, grows, set } = begin(false)
    set(true)
    expect([presence.phase, fades.value, grows.value]).toEqual(["entering", 0, 0.94])
    time.pass(120)
    expect([presence.phase, presence.progress]).toEqual(["entering", 1])
    time.pass(79)
    expect(presence.phase).toBe("entering")
    time.pass(1)
    expect([presence.phase, grows.value]).toEqual(["open", 1])
    expect(time.asked()).toBe(0)
  })

  test("is there until its exit has ended", () => {
    const { presence, time, set } = begin(true)
    set(false)
    expect(presence.phase).toBe("leaving")
    time.pass(119)
    expect(presence.phase).toBe("leaving")
    time.pass(1)
    expect([presence.phase, presence.progress]).toEqual(["gone", 0])
  })

  test("is on its way in the moment in which it is told, before anything has moved", () => {
    const one = begin(true)
    one.settings.isOpen = false
    expect(one.presence.phase).toBe("leaving")
    const other = begin(false)
    other.settings.isOpen = true
    expect(other.presence.phase).toBe("entering")
  })

  test("turns round from where it is, in both directions", () => {
    const { presence, time, fades, grows, set } = begin(true)
    set(false)
    time.pass(20)
    const [opacityThen, scaleThen] = [fades.value, grows.value]
    expect(opacityThen).toBeLessThan(1)
    expect(opacityThen).toBeGreaterThan(0)
    set(true)
    expect([presence.phase, fades.value, grows.value]).toEqual(["entering", opacityThen, scaleThen])
    time.pass(30)
    const there = transitionAt(out(durations.d200), { position: scaleThen, target: 1, speed: 0 }, 30)
    expect(grows.value).toBeCloseTo(there.position, 6)
    const half = grows.value
    set(false)
    expect([presence.phase, grows.value]).toEqual(["leaving", half])
    time.pass(120)
    expect(presence.phase).toBe("gone")
  })

  test("under reduced motion only its opacity takes time, also when that is turned on on its way", () => {
    const { settings, presence, time, fades, grows, set } = begin(false)
    set(true)
    time.pass(40)
    settings.reduced = true
    time.pass(10)
    expect(grows.value).toBe(1)
    expect(fades.value).toBeLessThan(1)
    expect(presence.phase).toBe("entering")
    time.pass(70)
    expect(presence.phase).toBe("open")
    set(false)
    expect(grows.value).toBe(0.97)
    expect(fades.value).toBe(1)
    expect(presence.phase).toBe("leaving")
  })
})
