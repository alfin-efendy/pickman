// A press belongs to what it began on. While the page stays as it is, the browser sees to that. When the application
// changes it under a finger, the click may come to another record: Svelte writes other texts into the same element,
// or a finger is lifted over what has moved there. So each root keeps one record of every gesture, from the moment
// that something goes down until the browser has sent its click, whatever groups and Fields come and go meanwhile.
//
// How a click comes about, and which gesture it belongs to:
// - Mouse, finger, pen: to the pointer that was lifted right before it, once. It has the `pointerId` of that, except
//   that of a finger in WebKit.
// - A `<label>`: the click on the label is that of the pointer. The browser makes a second one out of it, for the
//   control, which belongs to no gesture.
// - `element.click()`, a screen reader, a voice: to none. What belongs to none always counts.
// - A key: Enter clicks each time that it goes down, also when it repeats, and Space when it is let go. So the key is
//   asked, and its default click too: a key handler can change the action before the click.
// How a gesture ends without a click that counts: the browser takes the pointer away, the user goes to another window,
// or what it began on is gone, disabled, another one, or no more where it was. It stays called off until the next one.

import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

import { rootsOf, standsIn } from "./roots"

type Root = Document | ShadowRoot
type Point = Pick<MouseEvent, "clientX" | "clientY">

/** What a press is for: the element that is pressed, and all that makes it that one and no other. */
export type Target = readonly [element: Element, ...what: unknown[]]

/**
 * What a press on an element is for, as the page is now: nothing for what is disabled. `isEnd` asks where it may end,
 * which may be more than where it begins.
 */
export type Find = (at: Element, isEnd: boolean) => Target | undefined

type Gesture = {
  /** Nothing once it is called off, or when it began on what nobody here cares for. */
  target?: Target | undefined
  readonly find?: Find | undefined
  /** A point of the target when a pointer went down on it. A key has none. */
  readonly point?: Point | undefined
  /** Whether that is not where the pointer is: a browser may take a finger beside something for one on it. */
  readonly isBeside?: boolean
  /** When its pointer was lifted. Its click comes next. */
  liftedAt?: number
}

type Hear = (isHeld: boolean) => void

type Gestures = {
  readonly finds: Set<Find>
  /** Hears of a new one whether a pointer holds something now, and of each change. */
  hear: (one: Hear) => () => void
  /** What the gesture of this event is still good for. Null for an event without one. */
  goodFor: (event: Event) => Target | undefined | null
  /** Ends, unless somebody still needs it. */
  leave: () => void
}

export const rootOf = (element: Element) => element.getRootNode() as Root

const isSame = (one: Target | undefined, other: Target | undefined) =>
  one !== undefined && one.length === other?.length && one.every((part, index) => part === other[index])

const middleOf = (element: Element): Point => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { clientX: left + width / 2, clientY: top + height / 2 }
}

/** A finger in WebKit clicks under another id. So long after it was lifted, in ms, a click is that of somebody else. */
const RIGHT_BEHIND = 1000

const known = new WeakMap<Root, Gestures>()
// If every holder goes, a replacement must still refuse a click from before it came. Keep only
// the numbers, never the old elements, their listeners or a reference from the window to a shadow root.
const abandoned = new WeakMap<Root, number[]>()

function gesturesIn(root: Root): Gestures {
  const before = known.get(root)
  if (before) return before

  const finds = new Set<Find>()
  /** By the id of the pointer or the name of the key. */
  const all = new Map<number | string, Gesture>()
  // The lift may have come while nobody was listening. The next down clears these too.
  for (const id of abandoned.get(root) ?? []) all.set(id, { liftedAt: Infinity })
  /** The events that belonged to a gesture, with what that was still good for. */
  const judged = new WeakMap<Event, Target | undefined>()

  const under = ({ clientX, clientY }: Point, find: Find) => {
    const at = root.elementFromPoint(clientX, clientY)
    return at ? find(at, true) : undefined
  }

  function begin(id: number | string, event: Event, point?: Point) {
    // For who listens at a root, this is an element of that, also when something in there has a root of its own.
    const at = event.target as Element | Document
    for (const find of finds) {
      const target = "closest" in at ? find(at, false) : undefined
      if (!target) continue
      const isBeside = point !== undefined && !isSame(target, under(point, find))
      all.set(id, { target, find, point: isBeside ? middleOf(target[0]) : point, isBeside })
      return
    }
    all.set(id, {})
  }

  // A fieldset may be enabled again before the observer runs. A press through a label or the
  // ground of a group (whose second element is the control) never reached the control's own listener.
  function changed(records: MutationRecord[]) {
    for (const { attributeName, target } of records) {
      if (attributeName !== "disabled" || !(target instanceof window.Element)) continue
      for (const gesture of all.values()) {
        if (!gesture.target || gesture.liftedAt !== undefined) continue
        const [, control] = gesture.target
        if (!(control instanceof window.Element)) continue
        if (
          target === control ||
          (target.matches("fieldset") &&
            target.contains(control) &&
            !target.querySelector(":scope > legend")?.contains(control))
        )
          gesture.target = undefined
      }
    }
    look()
  }

  /** Calls off what is no more as it was when it began. */
  function look() {
    for (const gesture of all.values()) {
      const { target, find, point, liftedAt } = gesture
      if (!target || !find || liftedAt !== undefined) continue
      const isThere = target[0].isConnected && isSame(target, find(target[0], true))
      if (!isThere || (point && !isSame(target, under(point, find)))) gesture.target = undefined
    }
    settle()
  }

  // A transform can carry the control away without a change to the tree or a scroll. Watch the place
  // of the down. The hit test in look decides: the press area need not shrink with the Button.
  const places = new Map<Gesture, IntersectionObserver>()
  function watchPlace(element: Element, { clientX, clientY }: Point) {
    const { ownerDocument } = element
    const { clientWidth, clientHeight } = ownerDocument.documentElement
    const top = Math.floor(clientY)
    const left = Math.floor(clientX)
    const leaves = new IntersectionObserver(look, {
      root: ownerDocument,
      rootMargin: `${-top}px ${left + 1 - clientWidth}px ${top + 1 - clientHeight}px ${-left}px`,
    })
    leaves.observe(element)
    return leaves
  }

  let stopWatching: (() => void) | undefined
  /** Watches the page while something is held, and never else. */
  function settle() {
    const held = [...all.values()].filter(({ target, liftedAt }) => target && liftedAt === undefined)
    for (const [gesture, observer] of places) {
      if (held.includes(gesture)) continue
      observer.disconnect()
      places.delete(gesture)
    }
    for (const gesture of held)
      if (gesture.point && !places.has(gesture))
        places.set(gesture, watchPlace(gesture.target![0], gesture.point))
    if (held.length === 0) {
      stopWatching?.()
      stopWatching = undefined
    } else if (!stopWatching) {
      const changes = new MutationObserver(changed)
      const what = { subtree: true, childList: true, characterData: true, attributes: true }
      const ends = rootsOf(root).map((one) => {
        changes.observe(one, what)
        return on(one as Document, "scroll", look, { capture: true })
      })
      // A lift outside the window may be heard only as a pointer returning without a button down.
      ends.push(
        on(
          window,
          "pointermove",
          ({ pointerId, buttons }) => {
            const gesture = all.get(pointerId)
            if (buttons === 0 && gesture?.target && gesture.liftedAt === undefined) {
              gesture.target = undefined
              settle()
            }
          },
          { capture: true },
        ),
      )
      stopWatching = () => {
        changes.disconnect()
        ends.forEach((end) => end())
      }
    }
  }

  // Who may not move while a pointer holds anything hears of that here: from the down, before the browser moves the
  // focus, until its click has come. A finger clicks a moment after the lift, with a mouse down of its own.
  const hears = new Set<Hear>()
  let isHeld = false
  /** The pointer, or nothing for the mouse down of a finger that was lifted. */
  let holder: number | undefined
  let released = 0
  let forgetMoves = () => {}
  function tell(next: boolean) {
    if (next === isHeld) return
    isHeld = next
    for (const hear of hears) hear(next)
  }
  function hold(id?: number) {
    if (hears.size === 0) return
    window.clearTimeout(released)
    forgetMoves()
    holder = id
    // As above, a lift outside the window may never be heard.
    forgetMoves = on(
      window,
      "pointermove",
      ({ pointerId, buttons }) => {
        if (buttons === 0 && (holder === undefined || pointerId === holder)) release()
      },
      { capture: true },
    )
    tell(true)
  }
  /** The click comes in the same task as the lift. */
  function release() {
    forgetMoves()
    window.clearTimeout(released)
    if (isHeld) released = window.setTimeout(() => tell(false), 0)
  }

  function goDown(event: PointerEvent) {
    if (!event.isPrimary) return
    hold(event.pointerId)
    // Those whose click never came.
    for (const [id, { liftedAt }] of all) if (liftedAt !== undefined) all.delete(id)
    all.delete(event.pointerId)
    if (event.button === 0) begin(event.pointerId, event, event)
    settle()
  }

  function goUp(event: PointerEvent) {
    if (event.pointerId === holder) release()
    const gesture = all.get(event.pointerId)
    if (!gesture) return
    look()
    const { target, find, isBeside } = gesture
    // A finger may leave something by a few px, and the browser sends its click there still.
    if (find && !isBeside && !isSame(target, under(event, find))) gesture.target = undefined
    gesture.liftedAt = event.timeStamp
    settle()
  }

  // Enter and Space can click as the default action of the key event, never in a later task.
  let fromKey: { event: KeyboardEvent; target: Target; timer: number } | undefined
  function forgetKey() {
    if (fromKey) window.clearTimeout(fromKey.timer)
    fromKey = undefined
  }

  function click(event: PointerEvent) {
    if (event.isTrusted && event.detail === 0 && fromKey && event.target === fromKey.target[0]) {
      if (!fromKey.event.defaultPrevented) judged.set(event, fromKey.target)
      forgetKey()
      return
    }
    // The browser names the pointer that clicked. A script or a screen reader may count clicks too,
    // but must not use up the lift of a real pointer, even one that never got its click.
    if (!event.isTrusted || !event.pointerType || event.detail === 0) return
    const lifted = [...all].filter(([, { liftedAt }]) => liftedAt !== undefined)
    const its =
      lifted.find(([id]) => id === event.pointerId) ??
      lifted.find(([, { liftedAt }]) => event.timeStamp - liftedAt! < RIGHT_BEHIND)
    if (!its) return
    const [id, { target, find }] = its
    all.delete(id)
    judged.set(event, find && isSame(target, under(event, find)) ? target : undefined)
  }

  function key(event: KeyboardEvent) {
    if (event.key !== "Enter" && event.key !== " ") return
    if (event.type === "keydown" && !event.repeat) begin(event.key, event)
    const target = all.get(event.key)?.target
    judged.set(event, target)
    forgetKey()
    if (target && event.type === (event.key === "Enter" ? "keydown" : "keyup"))
      fromKey = { event, target, timer: window.setTimeout(forgetKey, 0) }
    if (event.type === "keyup") all.delete(event.key)
    settle()
  }

  function cancel({ pointerId }: PointerEvent) {
    if (all.delete(pointerId)) settle()
    if (pointerId === holder) release()
  }

  /** The user goes to another window, where nobody hears how it ends. */
  function goAway() {
    for (const [id, gesture] of all) {
      if (typeof id === "string") all.delete(id)
      else gesture.target = undefined
    }
    settle()
    release()
  }

  const page = root as Document
  const window = (root.ownerDocument ?? page).defaultView!
  const first = { capture: true }
  const ends = [
    on(page, "pointerdown", goDown, first),
    on(page, "click", click as (event: MouseEvent) => void, first),
    on(page, "keydown", key, first),
    // Outside of a shadow root too: the focus may have moved between the down and the up.
    on(window, "keyup", key, first),
    on(window, "pointerup", goUp, first),
    on(window, "pointercancel", cancel, first),
    on(page, "mousedown", () => hold(holder), first),
    on(window, "mouseup", release, first),
    on(window, "blur", goAway),
    forgetKey,
    () => {
      forgetMoves()
      window.clearTimeout(released)
    },
  ]

  /** A gesture may outlive the group that it began in, and the next one asks for it. */
  function leave() {
    if (finds.size > 0) return
    abandoned.set(
      root,
      [...all.keys()].filter((id) => typeof id === "number"),
    )
    all.clear()
    settle()
    ends.forEach((end) => end())
    known.delete(root)
  }

  const gestures: Gestures = {
    finds,
    hear(one) {
      hears.add(one)
      if (isHeld) one(true)
      return () => void hears.delete(one)
    },
    goodFor: (event) => (judged.has(event) ? judged.get(event) : null),
    leave,
  }
  known.set(root, gestures)
  return gestures
}

export type HeldPress = {
  /** Whether this event, a click or one of a key, may press `target` now: its gesture is still good for that, or it has none. */
  allows(event: Event, target: Target): boolean
  end(): void
}

/**
 * For whoever owns a press in `area`. `find` says what a press there is for, and nothing for one that is not its own.
 * `hear` is told while a pointer holds anything around `area`, whatever that is, for what may not move then.
 */
export function heldPress(area: Element, find: Find, hear?: (isHeld: boolean) => void): HeldPress {
  const gestures = gesturesIn(rootOf(area))
  gestures.finds.add(find)
  const deafen = hear && gestures.hear(hear)
  return {
    allows(event, target) {
      const good = gestures.goodFor(event)
      return good === null || isSame(good, target)
    },
    end() {
      deafen?.()
      gestures.finds.delete(find)
      gestures.leave()
    },
  }
}

/** A reference may name a hidden label directly, but a hidden part of a visible label says nothing. */
function hidden(element: Element): boolean {
  if (element.getAttribute("aria-hidden") === "true") return true
  const { display, visibility } = getComputedStyle(element)
  return display === "none" || visibility === "hidden" || visibility === "collapse"
}

function textOf(element: Element, includeHidden = hidden(element)): string {
  const own = element.getAttribute("aria-label")?.trim() || element.getAttribute("alt")
  if (own) return own
  let text = ""
  for (const child of element.childNodes) {
    if (child.nodeType === 3) text += child.nodeValue
    else if (child.nodeType === 1 && (includeHidden || !hidden(child as Element)))
      text += textOf(child as Element, includeHidden)
  }
  return text
}

/** What a control is called for a screen reader. */
export function nameOf(control: Element): string {
  const ids = control.getAttribute("aria-labelledby")?.split(/\s+/) ?? []
  const named = ids.map((id) => rootOf(control).getElementById(id)).filter((one) => one !== null)
  return (
    named
      .map((element) => textOf(element))
      .join(" ")
      .trim() || textOf(control).trim()
  )
}

/** The id that the application gave a control, which makes it that one whatever it is called. A Field gives one too. */
export function ownIdOf({ id, dataset }: HTMLElement): string | undefined {
  return id === "" || id === `${dataset["fieldControl"]}-control` ? undefined : `#${id}`
}

/** What can take no press now. */
export const isOff = (control: Element) => control.matches(":disabled, [aria-disabled=true]")

/** For an element around Buttons that may change while one of them is held. */
export const keepsPress: Attachment<HTMLElement> = (area) => {
  function buttonAt(at: Element): Target | undefined {
    const button = at.closest<HTMLElement>("[data-pressable]")
    if (!button || !standsIn(area, button) || isOff(button)) return undefined
    return [button, ownIdOf(button) ?? nameOf(button)]
  }
  const press = heldPress(area, buttonAt)

  function ask(event: Event) {
    const button = buttonAt(event.target as Element)
    if (!button || press.allows(event, button)) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const ends = (["click", "keydown", "keyup"] as const).map((type) => on(area, type, ask, { capture: true }))
  return () => {
    ends.forEach((end) => end())
    press.end()
  }
}
