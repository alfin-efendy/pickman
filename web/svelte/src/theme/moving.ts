// A number on its way to a target. Svelte's own Spring has no mass and depends on the refresh rate of
// the screen, so the movements of the kit are worked out by `transitionAt`.

import { onDestroy, untrack } from "svelte"
import { createSubscriber } from "svelte/reactivity"

import { transitionAt, type MotionStart, type Transition } from "../behavior/spring"
import { browserClock, type Clock } from "./clock"
import { getTheme } from "./get-theme"

/**
 * `place` is a position, a size or a scale, which jumps under reduced motion. `look` is an opacity or
 * a colour, which keeps its motion.
 */
export type Kind = "place" | "look"

type Movement = { from: MotionStart; transition: Transition; since: number }

export class Moving {
  readonly #kind: Kind
  readonly #reduced: () => boolean
  readonly #clock: Clock
  readonly #read: () => void
  #changed = () => {}
  #value: number
  #movement: Movement | undefined
  #asked: number | undefined

  constructor(start: number, kind: Kind, reduced: () => boolean, clock: Clock = browserClock) {
    this.#value = start
    this.#kind = kind
    this.#reduced = reduced
    this.#clock = clock
    this.#read = createSubscriber((changed) => {
      this.#changed = changed
      return () => (this.#changed = () => {})
    })
  }

  /** Where it is, at the last frame. What reads it on a page follows it. */
  get value(): number {
    this.#read()
    return this.#value
  }

  /**
   * Sends it to `target` from where it is. A spring takes its speed along, and a movement with a
   * duration takes its whole time.
   */
  to(target: number, transition: Transition): void {
    if (target === (this.#movement?.from.target ?? this.#value)) return
    // An effect that sends it on does not run again because the user has turned motion off.
    if (this.#kind === "place" && untrack(this.#reduced)) return this.jump(target)
    const since = this.#clock.now()
    const { position, speed } = this.#movement
      ? at(this.#movement, since)
      : { position: this.#value, speed: 0 }
    this.#movement = { from: { position, target, speed }, transition, since }
    this.#asked ??= this.#clock.ask(this.#frame)
  }

  /** Sets it at once, without a movement. */
  jump(target: number): void {
    this.stop()
    if (target === this.#value) return
    this.#value = target
    this.#changed()
  }

  /** Leaves it where it is. */
  stop(): void {
    if (this.#asked !== undefined) this.#clock.cancel(this.#asked)
    this.#asked = this.#movement = undefined
  }

  #frame = (time: number) => {
    this.#asked = undefined
    if (!this.#movement) return
    if (this.#kind === "place" && this.#reduced()) return this.jump(this.#movement.from.target)
    const { position, settled } = at(this.#movement, time)
    this.#value = position
    if (settled) this.#movement = undefined
    else this.#asked = this.#clock.ask(this.#frame)
    this.#changed()
  }
}

/** A frame may have begun shortly before the movement did, and then shows its start. */
const at = ({ from, transition, since }: Movement, time: number) =>
  transitionAt(transition, from, time - since)

/** A number that moves under the theme around the component. Call it while the component starts. */
export function moving(start: number, kind: Kind): Moving {
  const theme = getTheme()
  const value = new Moving(start, kind, () => theme.reduced)
  onDestroy(() => value.stop())
  return value
}
