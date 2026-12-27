// Where a movement gets its time and its frames from. A test gives one of its own.

export type Clock = {
  /** The time now, in milliseconds, on the scale of the frames. */
  now(): number
  /** Asks for the next frame, which tells its time. */
  ask(frame: (time: number) => void): number
  cancel(asked: number): void
}

export const browserClock: Clock = {
  now: () => performance.now(),
  ask: (frame) => requestAnimationFrame(frame),
  cancel: (asked) => cancelAnimationFrame(asked),
}
