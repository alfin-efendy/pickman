// Whether something that comes and goes is on the page, such as a panel. It is there from the moment in
// which it opens until its exit has ended. It turns round from where it is, because it keeps nothing but
// where its movements are: they alone say how far it has come.

import type { Transition } from "./spring"

/** A number on its way, such as `moving(…)`. */
export type Mover = {
  readonly value: number
  /** Sends it on from where it is. */
  to(target: number, transition: Transition): void
  /** Sets it at once. */
  jump(target: number): void
}

/** What one number does when the panel opens and when it closes, as `motion` of a contract has it. */
export type Passage = {
  readonly opens: { readonly from: number; readonly to: number; readonly transition: Transition }
  readonly closes: { readonly to: number; readonly transition: Transition }
}

export type Movement = { readonly mover: Mover; readonly passage: Passage }

export type Phase = "entering" | "open" | "leaving" | "gone"

/** Where a mover stands before the first movement. */
export const startOf = ({ opens, closes }: Passage, isOpen: boolean): number =>
  isOpen ? opens.to : closes.to

export class Presence {
  readonly #isOpen: () => boolean
  readonly #opacity: Movement
  readonly #all: readonly Movement[]

  /** Every panel fades, so its opacity comes first. The movers stand where `startOf` says. */
  constructor(isOpen: () => boolean, opacity: Movement, ...others: Movement[]) {
    this.#isOpen = isOpen
    this.#opacity = opacity
    this.#all = [opacity, ...others]
  }

  /** What reads it on a page follows it. It changes in the same moment as `isOpen`. */
  get phase(): Phase {
    if (this.#isOpen()) return this.#areAt((passage) => passage.opens.to) ? "open" : "entering"
    return this.#areAt((passage) => passage.closes.to) ? "gone" : "leaving"
  }

  /** How much of it is there, from 0 to 1. */
  get progress(): number {
    return this.#opacity.mover.value
  }

  /** Sends all of it to where `isOpen` wants it now. Call it when that has changed. */
  follow(): void {
    const isOpen = this.#isOpen()
    // Only what was gone begins where the contract lets it begin. Anything else goes on from where it is.
    if (isOpen && this.#areAt((passage) => passage.closes.to))
      for (const { mover, passage } of this.#all) mover.jump(passage.opens.from)
    for (const { mover, passage } of this.#all) {
      const { to, transition } = isOpen ? passage.opens : passage.closes
      mover.to(to, transition)
    }
  }

  #areAt(end: (passage: Passage) => number): boolean {
    return this.#all.every(({ mover, passage }) => mover.value === end(passage))
  }
}
