// The time of a case, inside its page. It stands still until the runner lets it go on, so a case ends
// the same on a slow machine, and a timer that only waits never runs out by itself. This module comes
// first in the page and imports nothing: what loads after it finds this clock in the place of the
// browser's own.

/** What the browser itself does. The runner needs it to let the browser draw. */
const real = { frame: requestAnimationFrame.bind(window), now: Date.now() }

type Timer = { at: number; call: () => void; every: number | undefined }

/** Somewhere above 0, as on a page that has been open for a moment. */
let time = 1000
let next = 1
/** Whether time is going on. What a timer sets then for "at once" comes a moment later. */
let passing = false
const timers = new Map<number, Timer>()
const frames = new Map<number, FrameRequestCallback>()

/** The movements of the stylesheet that follow this clock. */
const held = new WeakSet<Animation>()

/** How many loops of the kit run, each with one frame that it asks for. The page knows them. */
let loops = () => 0
export const countLoopsWith = (count: () => number): void => void (loops = count)

function setTimer(handler: TimerHandler, delay: number | undefined, isRepeated: boolean, given: unknown[]) {
  if (typeof handler !== "function") throw new Error("the clock of a case runs functions only")
  const wait = Math.max(Number(delay) || 0, isRepeated || passing ? 1 : 0)
  timers.set(next, { at: time + wait, call: () => handler(...given), every: isRepeated ? wait : undefined })
  return next++
}

const PageDate = Date
class DateOfACase extends PageDate {
  constructor(...given: [] | ConstructorParameters<typeof Date>) {
    if (given.length === 0) super(DateOfACase.now())
    else super(...(given as ConstructorParameters<typeof Date>))
  }
  static override now = () => real.now + time
}

Object.assign(window, {
  setTimeout: (handler: TimerHandler, delay?: number, ...given: unknown[]) =>
    setTimer(handler, delay, false, given),
  setInterval: (handler: TimerHandler, delay?: number, ...given: unknown[]) =>
    setTimer(handler, delay, true, given),
  clearTimeout: (id?: number) => void timers.delete(id ?? 0),
  clearInterval: (id?: number) => void timers.delete(id ?? 0),
  requestAnimationFrame: (frame: FrameRequestCallback) => {
    frames.set(next, frame)
    return next++
  },
  cancelAnimationFrame: (id: number) => void frames.delete(id),
  Date: DateOfACase,
})
performance.now = () => time

/** Calls it as the browser would: an error is told to the page and stops nothing else. */
function call(one: () => void): void {
  try {
    one()
  } catch (error) {
    reportError(error)
  }
}

/**
 * Promises and observers get their turn, also what they start in turn. A task of the browser would be
 * surer, but WebKit takes 15 ms for one, and a second of a case has 62 frames.
 */
async function turn(): Promise<void> {
  for (let round = 0; round < 20; round++) await null
}

/** The browser draws, and tells of what it saw: a new size, the end of a transition, an opened panel. */
const drawn = async () => {
  await new Promise((resolve) => real.frame(resolve))
  await turn()
}

async function run(id: number, timer: Timer): Promise<void> {
  if (!timers.has(id)) return // One that ran before it has taken it away.
  if (timer.every === undefined) timers.delete(id)
  else timer.at = time + timer.every
  call(timer.call)
  await turn()
}

/** Every callback that waits for a frame now, and how many. One that asks again gets the next frame. */
async function runFrames(): Promise<number> {
  const due = [...frames]
  for (const [id, frame] of due) if (frames.delete(id)) call(() => frame(time))
  if (due.length > 0) await turn()
  return due.length
}

/** What the stylesheet moves and what comes to an end. A loop is none of them. */
const finite = () =>
  document
    .getAnimations()
    .filter(
      (animation) =>
        (animation.playState === "running" || held.has(animation)) &&
        Number.isFinite(animation.effect?.getComputedTiming().endTime),
    )

/** Takes the movements that have just begun from the time of the browser into this one. */
function hold(): void {
  for (const animation of finite()) {
    if (held.has(animation) && animation.playState === "paused") continue
    animation.pause()
    // The few milliseconds that it has run in the time of the browser do not count.
    if (!held.has(animation)) animation.currentTime = 0
    held.add(animation)
  }
}

/** Gives whether one of them came to its end. */
function moveOn(ms: number): boolean {
  let ended = false
  for (const animation of finite()) {
    const end = Number(animation.effect!.getComputedTiming().endTime)
    const at = Number(animation.currentTime) + ms * animation.playbackRate
    if (at < end && at > 0) animation.currentTime = at
    else {
      held.delete(animation)
      animation.finish()
      ended = true
    }
  }
  return ended
}

/** Whether something moves that comes to an end. */
export const moves = (): boolean => frames.size > loops() || finite().length > 0

/** Whether anything still asks for another frame, a loop too. */
export const asksForFrames = (): boolean =>
  frames.size > 0 || document.getAnimations().some(({ playState }) => playState === "running")

/** What still waits for its time. Once the component is gone, nothing should. */
export const pending = () => ({ timers: timers.size > 0, frames: frames.size > 0 })

/** The same as numbers, loops among them. */
export const waiting = () => ({ timers: timers.size, frames: frames.size })

/** Draws what has changed, without any time. What asked for a frame may ask for one more. */
export async function draw(): Promise<void> {
  for (let round = 0; round < 3; round++) {
    await turn()
    const due = [...timers].filter(([, { at }]) => at <= time)
    for (const [id, timer] of due) await run(id, timer)
    const ran = due.length + (await runFrames())
    hold()
    await drawn()
    if (ran <= loops() && frames.size <= loops()) return
  }
}

/** Time goes on, and one frame is drawn at its end. */
async function pass(ms: number): Promise<void> {
  const end = time + ms
  hold()
  passing = true
  for (;;) {
    const due = [...timers]
      .filter(([, { at }]) => at <= end)
      .sort(([, one], [, other]) => one.at - other.at)[0]
    if (!due) break
    time = Math.max(time, due[1].at)
    await run(...due)
  }
  passing = false
  time = end
  const ended = moveOn(ms)
  await runFrames()
  if (ended) await drawn()
  else await turn()
}

/** The time between two frames. */
const FRAME = 16

/** Time goes on, also while nothing moves. */
export async function wait(ms: number): Promise<void> {
  for (const end = time + ms; time < end;) await pass(Math.min(FRAME, end - time))
  await draw()
}

/** What still asks for time: a timer, a frame, or a movement of the stylesheet, with or without an end. */
function busy(): string | undefined {
  if (timers.size > 0) return "a timer"
  if (frames.size > 0) return "a frame callback"
  const runs = document.getAnimations().some(({ playState }) => playState === "running")
  return runs || finite().length > 0 ? "an animation" : undefined
}

/** How long that may take which comes once, such as three toasts that go one after another. */
const ONCE = 30_000

/**
 * Lets time go on until nothing asks for it any more. From then on the page has to rest for a second.
 * Gives what does not let it, or nothing.
 */
export async function unrest(): Promise<string | undefined> {
  for (const end = time + ONCE; time < end;) {
    if (busy() !== undefined) {
      await pass(FRAME)
      continue
    }
    const before = next
    for (const second = time + 1000; time < second && next === before && busy() === undefined;) {
      await pass(100)
      // What the browser tells of by itself comes in its own time, and may begin something.
      await drawn()
    }
    if (next === before && busy() === undefined) return undefined
  }
  return busy() ?? "something that begins again and again"
}

/** How long something may move before it counts as a loop that does not say so. */
const LONGEST = 10_000

/** Lets time go on until it is enough, but only while something moves. False: it moves for ever. */
export async function whileMoving(isEnough: () => boolean): Promise<boolean> {
  const end = time + LONGEST
  while (!isEnough()) {
    if (!moves()) {
      // A movement that ends may begin the next one.
      await draw()
      if (!moves()) return true
    }
    if (time >= end) return false
    await pass(FRAME)
  }
  return true
}
