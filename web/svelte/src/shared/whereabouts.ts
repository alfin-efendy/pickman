// Hears of what may move, hide or take away an element of the page. No browser tells where an element is, only that
// something has happened which may matter: a scroll, a change of the tree, an animation. So one look at where it
// really is follows on all of these, and while the page rests, nothing runs.
//
// Two things tell of no change: a rule of a stylesheet that takes hold without one, such as `:hover`, and what a
// script does to a stylesheet or starts with `animate(…)`. Then an observer tells that the element has left its
// place, one frame later, and only as long as some of it can be seen.

import { on } from "svelte/events"

import { holds, rootsOf } from "./roots"

/** What happens in the page before it is drawn: the look comes in time for the same frame. */
const AT_ONCE = ["scroll"]
const SOON = [
  // An image has got its size, and a field its new lines.
  "load",
  "input",
  "transitionrun",
  "transitionend",
  "transitioncancel",
  "animationstart",
  "animationend",
  "animationcancel",
]

/** What an animation may change without moving anything, also when it never ends. */
const ONLY_PAINT = /color|opacity|background|shadow|filter|fill|stroke|outline|visibility|clip|mask/i
const NOT_A_PROPERTY = ["offset", "computedOffset", "easing", "composite"]

/**
 * Calls `look` each time that something may have happened to `element`, until what this gives back is called. What
 * happens in `own`, which goes where the element goes, does not count.
 */
export function whereabouts(element: HTMLElement, own: Element, look: () => void): () => void {
  const { ownerDocument: document } = element
  const window = document.defaultView!
  const roots = rootsOf(element)
  let frame: number | undefined
  let leaves: IntersectionObserver | undefined
  let last = ""
  let stopped = false

  function check(): void {
    // An intersection already queued when another observer took the panel away can still arrive.
    if (stopped) return
    look()
    const { left, top, right, bottom } = element.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    // How far it is from each side of the window.
    const now = [top, clientWidth - right, clientHeight - bottom, left]
      .map((far) => `${-Math.floor(far)}px`)
      .join(" ")
    const hasMoved = now !== last
    if (hasMoved) {
      last = now
      leaves?.disconnect()
      leaves = undefined
    }
    // What has moved may go on doing so. The observer comes when it rests, and nothing gets lost before that.
    if (hasMoved || isCarried()) soon()
    else leaves ??= tellsWhenItLeaves(now)
  }

  const soon = () =>
    void (frame ??= window.requestAnimationFrame(() => {
      frame = undefined
      check()
    }))

  /** Whether an animation runs that may take the element along. One that scrolls with the page tells by itself. */
  const isCarried = () =>
    roots.some((root) =>
      (root as Document | ShadowRoot).getAnimations().some(({ playState, timeline, effect }) => {
        if (playState !== "running" || timeline !== document.timeline) return false
        const { target } = effect as KeyframeEffect
        const { progress, endTime } = effect!.getComputedTiming()
        if (!target || typeof progress !== "number" || own.contains(target)) return false
        // One without an end, such as a spinner, moves nothing but what stands in it.
        if (!Number.isFinite(endTime) && !holds(target, element)) return false
        const names = (effect as KeyframeEffect).getKeyframes().flatMap((one) => Object.keys(one))
        return names.some((name) => !NOT_A_PROPERTY.includes(name) && !ONLY_PAINT.test(name))
      }),
    )

  /** An element can only be observed as it leaves an area, so the area is just as large as the element. */
  function tellsWhenItLeaves(rootMargin: string): IntersectionObserver {
    const leaves = new IntersectionObserver(check, {
      root: document,
      rootMargin,
      // Where something hides a piece of it, it is never all there.
      threshold: Array.from({ length: 101 }, (_, at) => at / 100),
    })
    leaves.observe(element)
    return leaves
  }

  const changes = new MutationObserver((records) => {
    if (records.some(({ target }) => !own.contains(target))) soon()
  })
  const sizes = new ResizeObserver(soon)
  sizes.observe(element)
  const ends = [
    () => window.cancelAnimationFrame(frame ?? 0),
    () => leaves?.disconnect(),
    () => sizes.disconnect(),
    () => changes.disconnect(),
    on(window, "resize", check),
  ]
  for (const root of roots) {
    changes.observe(root, { subtree: true, childList: true, characterData: true, attributes: true })
    for (const name of AT_ONCE) ends.push(on(root as Document, name, check, { capture: true, passive: true }))
    for (const name of SOON) ends.push(on(root as Document, name, soon, { capture: true, passive: true }))
  }
  check()
  return () => {
    stopped = true
    ends.forEach((end) => end())
  }
}
