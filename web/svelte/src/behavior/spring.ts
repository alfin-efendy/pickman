// Where a movement is at a moment. A spring is solved exactly, not step by step, so a long frame
// lands where many short ones would have. The cases stand in design/vectors/springs.json.

import { curveAt, curveSlopeAt, type Cubic } from "./curve"

/** `damping` is the coefficient, not the ratio. */
export type Spring = { stiffness: number; damping: number; mass: number }

/** A movement that takes `duration` milliseconds, along a curve. */
export type Timed = { duration: number; curve: Cubic }

export type Transition = Spring | Timed

/** Where a movement begins and where it goes. `speed` is per second, in the unit of the position. */
export type MotionStart = { position: number; target: number; speed: number }

/** Where a movement is. Once it has settled, it is exactly at its target and rests. */
export type MotionState = { position: number; speed: number; settled: boolean }

/** A spring has settled when it will never again be further from its target than this. */
const SETTLED_WITHIN = 0.00005

/** The spring `ms` milliseconds after `start`. */
export function springAt(spring: Spring, start: MotionStart, ms: number): MotionState {
  const time = Math.max(0, ms) / 1000
  const decay = spring.damping / (2 * spring.mass)
  const frequency = Math.sqrt(spring.stiffness / spring.mass)
  const form = decay * decay - frequency * frequency
  const from = start.position - start.target

  let distance: number
  let speed: number
  if (form < 0) {
    // Below the critical damping: it swings around its target.
    const swing = Math.sqrt(-form)
    const b = (start.speed + decay * from) / swing
    const left = Math.exp(-decay * time)
    const cos = Math.cos(swing * time)
    const sin = Math.sin(swing * time)
    distance = left * (from * cos + b * sin)
    speed = left * ((b * swing - decay * from) * cos - (from * swing + decay * b) * sin)
  } else if (form === 0) {
    const b = start.speed + decay * from
    const left = Math.exp(-decay * time)
    distance = left * (from + b * time)
    speed = left * (b - decay * (from + b * time))
  } else {
    // Above it: two parts that fade at two rates.
    const apart = Math.sqrt(form)
    const slow = apart - decay
    const fast = -apart - decay
    const a = (start.speed - fast * from) / (slow - fast)
    const slowPart = a * Math.exp(slow * time)
    const fastPart = (from - a) * Math.exp(fast * time)
    distance = slowPart + fastPart
    speed = slow * slowPart + fast * fastPart
  }

  // What is left of its energy, as a distance. It never grows, so a settled spring stays settled.
  if (Math.hypot(distance, speed / frequency) <= SETTLED_WITHIN) return atRest(start.target)
  return { position: start.target + distance, speed, settled: false }
}

/**
 * The movement `ms` milliseconds after `start`. A curve begins with its own speed: only a spring
 * takes over `start.speed`.
 */
export function transitionAt(transition: Transition, start: MotionStart, ms: number): MotionState {
  if ("stiffness" in transition) return springAt(transition, start, ms)
  const { duration, curve } = transition
  const time = Math.max(0, ms)
  if (time >= duration) return atRest(start.target)
  const way = start.target - start.position
  const share = time / duration
  return {
    position: start.position + way * curveAt(curve, share),
    speed: (way * curveSlopeAt(curve, share) * 1000) / duration,
    settled: false,
  }
}

function atRest(target: number): MotionState {
  return { position: target, speed: 0, settled: true }
}
