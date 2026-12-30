// What every control does with a finger, a mouse and a keyboard, as section 1 of the components says.
//
//   const press = pressable({ get disabled() { return disabled }, onPress: () => onPress?.() })
//   <button data-part="control" {...press.control} {...rest}>
//
// The press itself is the `click` of the browser. It comes from a mouse, a finger, a pen, a key, a label
// and a screen reader alike, and from a pointer only when that lets go inside.

import "./press.css"

import { createAttachmentKey, type Attachment } from "svelte/attachments"
import type { HTMLAttributes } from "svelte/elements"
import { on } from "svelte/events"

import type { Transition } from "../behavior/spring"
import { moving } from "../theme/moving"
import { onFieldsetStop } from "./fieldset.svelte"
import { rootsOf } from "./roots"
import { triggerScope } from "./trigger-scope"

export type PressOptions = {
  /** It reacts to nothing, and Tab skips it. That it is announced so and dimmed is up to the component. */
  readonly disabled?: boolean | undefined
  /** It takes no press and keeps the focus, as while it loads. */
  readonly busy?: boolean | undefined
  readonly onPress?: (() => void) | undefined
  /** The keys that press it, if not both. Another one of the two then does nothing. */
  readonly keys?: readonly ("Enter" | "Space")[] | undefined
  /** How it shrinks while it is pressed: the variable of `look.css` with its scale, and the movement. */
  readonly shrink?: { readonly variable: `--pm-${string}-scale`; readonly transition: Transition } | undefined
}

export type Pressable = {
  /**
   * For the element that takes the focus, before `{...rest}`. It writes the states that hold, such as
   * `data-state-pressed`, and listens. A part smaller than `--pm-press-area` can be pressed beside it too.
   */
  readonly control: HTMLAttributes<HTMLElement>
  /** For the element that shrinks, which may be another one: `{@attach press.shrinks}`. */
  readonly shrinks: Attachment<HTMLElement>
  /** Its scale now, for `style:--pm-press-scale={press.scale}` on that element. */
  readonly scale: number
}

/** A click comes right behind the pointer that lets go. After so long, in ms, it is that of something else. */
const RIGHT_BEHIND = 1000

/** The states and the press of a control. Call it while the component starts. */
export function pressable(options: PressOptions): Pressable {
  const { keys = ["Enter", "Space"], shrink } = options
  const takesPress = $derived(!options.disabled && !options.busy)
  /** The panel that it opens, if any. */
  const trigger = triggerScope()

  let isHovered = $state(false)
  /** The pointer that went down on the control, until it lets go. */
  let pointer = $state<number>()
  let isInside = $state(false)
  /** Whether the keyboard brought the focus. */
  let isLined = $state(false)
  /** Whether the user is in another window. The control is still the active one here then. */
  let isAway = $state(false)

  const isPressed = $derived(takesPress && pointer !== undefined && isInside)

  // A press that was cancelled does not come back, nor does one begin that went down on a disabled control. Not
  // every browser tells of a pointer or a key on what is disabled, so from the first time on that it takes no press,
  // only what was seen to go down here counts when it is let go.
  let hasStopped = false
  /** The key that went down on the control, until it lets go. */
  let held: string | undefined
  /** When a pointer let go whose press does not count, until its click has come. */
  let lostAt: number | undefined

  const scale = moving(1, "place")

  const listens: Attachment<HTMLElement> = (element) => {
    let forgetPointer = () => {}

    const hasFocus = () => (element.getRootNode() as Document | ShadowRoot).activeElement === element

    function letGo(event: PointerEvent) {
      if (event.pointerId === pointer) pointer = undefined
      if (pointer === undefined) forgetPointer()
    }

    let waitsForDown = $state(false)
    function goUp(event: PointerEvent) {
      if (waitsForDown && event.isPrimary && event.button === 0) lostAt = event.timeStamp
    }

    function stop() {
      hasStopped = waitsForDown = true
      pointer = held = undefined
      forgetPointer()
    }

    $effect(() => {
      if (!takesPress) return stop()
      if (!waitsForDown) return
      // Only until the next press. An application may stop either pointer event before the control hears it,
      // and the browser still sends the click. A new press anywhere, also on a label, ends the wait.
      const page = windowOf(element)
      const up = on(
        page,
        "pointerup",
        (event) => {
          if (event.composedPath().includes(element)) goUp(event)
        },
        { capture: true },
      )
      const down = on(
        page,
        "pointerdown",
        (event) => {
          if (!event.isPrimary || event.button !== 0) return
          waitsForDown = false
          lostAt = undefined
          end()
        },
        { capture: true },
      )
      function end() {
        up()
        down()
      }
      return end
    })

    function goDown(event: PointerEvent) {
      if (givesWay(element, event)) return
      isLined = false
      if (event.button !== 0 || !event.isPrimary || !takesPress) return
      // The control may have moved to another window, where the first one hears nothing.
      waitsForDown = false
      lostAt = undefined
      // A finger holds on to what it went down on, and the browser would not tell when it leaves that.
      const target = event.target as Element
      if (target.hasPointerCapture(event.pointerId)) target.releasePointerCapture(event.pointerId)
      pointer = event.pointerId
      isInside = true
      forgetPointer()
      const ends = [
        on(windowOf(element), "pointerup", letGo, { capture: true }),
        // Something else has taken it over: the page scrolls, or a link is dragged.
        on(windowOf(element), "pointercancel", letGo, { capture: true }),
      ]
      forgetPointer = () => ends.forEach((end) => end())
    }

    /** The pointer is on the control. It may have been there before the control listened. */
    function enter(event: PointerEvent) {
      if (givesWay(element, event)) return leave(event)
      if (event.pointerType !== "touch") isHovered = true
      if (event.pointerId !== pointer) return
      isInside = true
      // It has let go where no page hears it, such as in a menu of the system.
      if (event.buttons === 0) letGo(event)
    }

    function leave(event: PointerEvent) {
      // A finger that has gone so far is no tap for the browser any more, also when it comes back.
      if (event.pointerType === "touch") return letGo(event)
      isHovered = false
      if (event.pointerId === pointer) isInside = false
    }

    function focus() {
      // A browser knows best whether a key brought the focus, but not that the user only comes back.
      if (!isAway) isLined = element.matches(":focus-visible")
      isAway = false
    }

    function blur() {
      isAway = hasFocus()
      if (!isAway) isLined = false
    }

    // Firefox and Safari tell neither when the control is taken out and put in elsewhere, as in a list that
    // is sorted: the focus is gone then, and the mouse may be far away.
    $effect(() => {
      if (!isLined && !isAway) return
      const moves = new MutationObserver(() => {
        if (!hasFocus()) blur()
      })
      for (const root of rootsOf(element)) moves.observe(root, { childList: true, subtree: true })
      return () => moves.disconnect()
    })
    $effect(() => {
      if (!isHovered) return
      // Outside of a closed shadow root, an event names what holds the root and not what stands in it.
      let inside = element as Element
      const ends = rootsOf(element).map((root) => {
        const own = inside
        if ("host" in root) inside = (root as ShadowRoot).host
        const elsewhere = (event: PointerEvent) => {
          if (!event.composedPath().includes(own)) leave(event)
        }
        return on(root as Document, "pointermove", elsewhere, { capture: true })
      })
      return () => ends.forEach((end) => end())
    })

    function key(event: KeyboardEvent) {
      const name = event.key === " " ? "Space" : event.key
      if (event.target !== element || (name !== "Space" && name !== "Enter")) return
      const counts = !hasStopped || held === name
      if (event.type === "keyup") held = undefined
      else if (!event.repeat && takesPress) held = name
      // A browser presses again and again while Enter is held, and on letting go of Space.
      if (!counts && (event.repeat || event.type === "keyup")) return event.preventDefault()
      // A link keeps the ways of its browser: Ctrl and Enter open it in a new tab.
      if (element.matches("a[href]")) return
      if (!keys.includes(name) || event.ctrlKey || event.altKey || event.metaKey) event.preventDefault()
    }

    function click(event: MouseEvent) {
      // Only a pointer counts its clicks. A script, a screen reader and a label press at any time, and a label may
      // count them too.
      const isLost = lostAt !== undefined && event.timeStamp - lostAt < RIGHT_BEHIND
      const counts = !(isLost && event.isTrusted && event.detail > 0)
      // A script can click from mouseup, before the click that belongs to that pointer.
      if (!counts) lostAt = undefined
      if (takesPress && counts) {
        options.onPress?.()
        return trigger.onPress?.(event.detail === 0)
      }
      // Nobody hears of it, as with a button that HTML itself disables.
      event.preventDefault()
      event.stopImmediatePropagation()
    }

    // On a page from a server, the user may have come before the scripts. A finger leaves a hover behind
    // that is none, so where there may be one, the mouse has to move first.
    element.dataset["listens"] = ""
    const leavesTrigger = trigger.onControl?.(element)
    isLined = hasFocus() && element.matches(":focus-visible")
    const mayBeTouch = "(hover: none), (any-pointer: coarse)"
    isHovered = element.matches(":hover") && !windowOf(element).matchMedia(mayBeTouch).matches

    const ends = [
      onFieldsetStop(element, () => {
        if (pointer !== undefined || held !== undefined) stop()
      }),
      on(element, "pointerenter", enter),
      on(element, "pointerleave", leave),
      on(element, "pointermove", enter),
      on(element, "pointerdown", goDown),
      on(element, "pointerup", goUp),
      // While something is dragged, a browser tells only this.
      on(element, "dragover", (event) => void givesWay(element, event)),
      on(element, "focus", focus),
      on(element, "blur", blur),
      on(element, "keydown", key),
      on(element, "keyup", key),
      on(element, "click", click),
    ]
    return () => {
      leavesTrigger?.()
      forgetPointer()
      ends.forEach((end) => end())
    }
  }

  const listening = createAttachmentKey()

  return {
    get control() {
      return {
        "data-pressable": "",
        "data-state-hover": (isHovered && !options.disabled) || undefined,
        "data-state-pressed": isPressed || undefined,
        "data-state-focus": (isLined && !options.disabled) || undefined,
        // The place in the order of Tab that it has anyway. Written down, Safari gives it the focus on a
        // click too, as every other browser does.
        tabindex: options.disabled ? undefined : 0,
        "aria-haspopup": trigger.opens,
        "aria-expanded": trigger.isOpen,
        "aria-controls": trigger.panel,
        [listening]: listens,
      }
    },

    shrinks(element) {
      if (!shrink) return
      $effect(() => {
        void isPressed
        // The attribute is written by now, so the stylesheet says how large the part has to be.
        const target = getComputedStyle(element).getPropertyValue(shrink.variable)
        scale.to(Number(target), shrink.transition)
      })
    },

    get scale() {
      return scale.value
    },
  }
}

/** The one in which the control stands. An application may draw into another one than that of its script. */
const windowOf = (element: Element) => element.ownerDocument.defaultView!

const isIn = ({ left, top, right, bottom }: DOMRect, { clientX: x, clientY: y }: MouseEvent) =>
  x >= left && x < right && y >= top && y < bottom

/**
 * A press area that reaches out of its control may lie over something beside it, which keeps its own
 * presses. Only the ground on which the control stands gives them away. Gives whether the control has
 * stepped back, which it does until the pointer is elsewhere.
 */
function givesWay(element: HTMLElement, event: MouseEvent): boolean {
  if (!element.isConnected || isIn(element.getBoundingClientRect(), event)) return false
  const there = (element.getRootNode() as Document | ShadowRoot).elementsFromPoint(
    event.clientX,
    event.clientY,
  )
  if (!element.contains(there[0] ?? null)) return false
  const below = there.find((one) => !element.contains(one))
  if (!below || below.contains(element)) return false
  element.dataset["givesWay"] = ""
  const comeBack = (event: PointerEvent) => {
    if (below.contains(event.target as Node)) return
    delete element.dataset["givesWay"]
    ends.forEach((end) => end())
    // It may be over something else now.
    givesWay(element, event)
  }
  const ends = [
    on(windowOf(element), "pointermove", comeBack, { capture: true }),
    on(windowOf(element), "pointerdown", comeBack, { capture: true }),
  ]
  return true
}
