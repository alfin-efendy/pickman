import { describe, expect, test } from "bun:test"

import { springAt } from "../behavior/spring"
import { curves, durations, springs } from "../tokens/values"
import { clockOfATest } from "./clock-of-a-test"
import { Moving, type Kind } from "./moving"

const fade = { duration: durations.d160, curve: curves.standard }

function begin(kind: Kind, start = 0, reduced = false) {
  const settings = { reduced }
  const time = clockOfATest()
  return { settings, time, moving: new Moving(start, kind, () => settings.reduced, time.clock) }
}

describe("a value that moves", () => {
  test("is on the spring at every frame, and exactly at its target in the end", () => {
    const { time, moving } = begin("place")
    moving.to(100, springs.glide)
    let ms = 0
    for (const step of [16, 32, 72]) {
      time.pass(step)
      ms += step
      const there = springAt(springs.glide, { position: 0, target: 100, speed: 0 }, ms).position
      expect(moving.value).toBeCloseTo(there, 6)
    }
    time.pass(5000)
    expect(moving.value).toBe(100)
  })

  test("asks for one frame at a time while it moves, and for none at rest", () => {
    const { time, moving } = begin("place")
    expect(time.asked()).toBe(0)
    moving.to(100, springs.glide)
    moving.to(50, springs.glide)
    expect(time.asked()).toBe(1)
    time.pass(16)
    expect(time.asked()).toBe(1)
    time.pass(5000)
    expect(time.asked()).toBe(0)
    moving.to(50, springs.glide)
    expect(time.asked()).toBe(0)
  })

  test("goes on without a jump, and with its speed, when it gets a new target on its way", () => {
    const { time, moving } = begin("place")
    moving.to(100, springs.pill)
    time.pass(80)
    const turn = springAt(springs.pill, { position: 0, target: 100, speed: 0 }, 80)
    expect(turn.speed).toBeGreaterThan(100)
    moving.to(0, springs.press)
    expect(moving.value).toBeCloseTo(turn.position, 6)
    // It still travels away from its new target, because it takes its speed along.
    time.pass(4)
    const after = springAt(springs.press, { position: turn.position, target: 0, speed: turn.speed }, 4)
    expect(moving.value).toBeCloseTo(after.position, 6)
    expect(moving.value).toBeGreaterThan(turn.position)
  })

  test("a new target with a duration starts from where it is and takes its whole time", () => {
    const { time, moving } = begin("look")
    moving.to(1, fade)
    time.pass(80)
    const half = moving.value
    expect(half).toBeGreaterThan(0)
    expect(half).toBeLessThan(1)
    moving.to(0, fade)
    expect(moving.value).toBe(half)
    time.pass(159)
    expect(moving.value).toBeGreaterThan(0)
    time.pass(1)
    expect(moving.value).toBe(0)
  })

  test("the same target again does not begin its time anew", () => {
    const { time, moving } = begin("look")
    moving.to(1, fade)
    time.pass(100)
    moving.to(1, fade)
    time.pass(60)
    expect(moving.value).toBe(1)
  })

  test("jump sets it at once, and the movement is over with its speed", () => {
    const { time, moving } = begin("place")
    moving.to(100, springs.glide)
    time.pass(40)
    moving.jump(30)
    expect(moving.value).toBe(30)
    expect(time.asked()).toBe(0)
    moving.to(31, springs.glide)
    time.pass(16)
    const there = springAt(springs.glide, { position: 30, target: 31, speed: 0 }, 16).position
    expect(moving.value).toBeCloseTo(there, 6)
  })

  test("a frame of 250 ms lands where many short ones would have", () => {
    const { time, moving } = begin("place")
    moving.to(1, springs.press)
    time.pass(250)
    const there = springAt(springs.press, { position: 0, target: 1, speed: 0 }, 250).position
    expect(moving.value).toBeCloseTo(there, 6)
  })

  test("a frame that began before the movement does not take it back", () => {
    const { time, moving } = begin("place", 10)
    moving.to(20, springs.glide)
    time.pass(-5)
    expect(moving.value).toBe(10)
    expect(time.asked()).toBe(1)
  })
})

describe("reduced motion", () => {
  test("a place is at its target in the next frame, and asks for nothing more", () => {
    const { time, moving } = begin("place", 0, true)
    moving.to(100, springs.glide)
    time.pass(16)
    expect(moving.value).toBe(100)
    expect(time.asked()).toBe(0)
  })

  test("a look takes its time", () => {
    const { time, moving } = begin("look", 0, true)
    moving.to(1, fade)
    time.pass(80)
    expect(moving.value).toBeGreaterThan(0)
    expect(moving.value).toBeLessThan(1)
    time.pass(80)
    expect(moving.value).toBe(1)
  })

  test("turned on in the middle of a movement, a place jumps to its end and a look goes on", () => {
    const one = begin("place")
    const other = begin("look")
    one.moving.to(100, springs.pill)
    other.moving.to(1, fade)
    for (const { time, settings } of [one, other]) {
      time.pass(80)
      settings.reduced = true
      time.pass(16)
    }
    expect(one.moving.value).toBe(100)
    expect(one.time.asked()).toBe(0)
    expect(other.moving.value).toBeGreaterThan(0)
    expect(other.moving.value).toBeLessThan(1)
    expect(other.time.asked()).toBe(1)
  })
})
