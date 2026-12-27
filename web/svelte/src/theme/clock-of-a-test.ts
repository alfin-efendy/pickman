// A clock that stands still until a test sets it on. Nothing of the package imports it.

import type { Clock } from "./clock"

export function clockOfATest() {
  let time = 1000
  let next = 1
  const asked = new Map<number, (time: number) => void>()
  const clock: Clock = {
    now: () => time,
    ask: (frame) => {
      asked.set(next, frame)
      return next++
    },
    cancel: (id) => void asked.delete(id),
  }
  return {
    clock,
    /** How many frames are asked for right now. */
    asked: () => asked.size,
    /** Time goes on, and one frame is drawn at its end. */
    pass(ms: number) {
      time += ms
      const due = [...asked.values()]
      asked.clear()
      for (const frame of due) frame(time)
    },
  }
}
