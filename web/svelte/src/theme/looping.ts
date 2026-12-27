// A number that goes through the same values for ever.

import { createSubscriber } from "svelte/reactivity"

import { curveAt, type Cubic } from "../behavior/curve"
import { browserClock, type Clock } from "./clock"
import { getTheme } from "./get-theme"

export class Looping {
  /** How many loops run now. A test that waits for the end of all motion leaves them out. */
  static running = 0

  readonly #values: readonly number[]
  readonly #duration: number
  readonly #curve: Cubic
  readonly #rests: () => boolean
  readonly #read: () => void
  #value: number

  constructor(
    values: readonly number[],
    duration: number,
    curve: Cubic,
    keep: boolean,
    reduced: () => boolean,
    clock: Clock = browserClock,
    watch: typeof createSubscriber = createSubscriber,
  ) {
    this.#values = values
    this.#duration = duration
    this.#curve = curve
    this.#rests = () => !keep && reduced()
    this.#value = values[0] as number
    // It begins with its first reader and ends with its last one, so a loop that rests or that
    // nobody shows asks for no frame.
    this.#read = watch((changed) => {
      const since = clock.now()
      const frame = (time: number) => {
        this.#value = this.#at(time - since)
        asked = clock.ask(frame)
        changed()
      }
      let asked = clock.ask(frame)
      Looping.running++
      return () => {
        Looping.running--
        clock.cancel(asked)
        this.#value = this.#values[0] as number
      }
    })
  }

  /** Where it is. What reads it on a page follows it, and follows reduced motion too. */
  get value(): number {
    if (this.#rests()) return this.#values.at(-1) as number
    this.#read()
    return this.#value
  }

  #at(ms: number): number {
    const way = ((Math.max(0, ms) % this.#duration) / this.#duration) * (this.#values.length - 1)
    const before = Math.floor(way)
    const from = this.#values[before] as number
    const to = this.#values[before + 1] as number
    return from + (to - from) * curveAt(this.#curve, way - before)
  }
}

/**
 * A number that goes through `values` once in each `duration`, and again. The curve runs once between
 * two of them. Under reduced motion it rests at the last value, unless `keep` stands behind it.
 * Call it while the component starts.
 */
export function looping(
  values: readonly number[],
  duration: number,
  curve: Cubic,
  keep?: "keep",
): { readonly value: number } {
  const theme = getTheme()
  return new Looping(values, duration, curve, keep === "keep", () => theme.reduced)
}
