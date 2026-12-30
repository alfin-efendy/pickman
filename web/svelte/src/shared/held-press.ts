// A press belongs to what it began on. The browser sees to that while the page stays as it is. When a list changes
// under a pointer that is held, the click may come to another record: Svelte writes other texts into the same
// element, or a finger is lifted over what has moved there. And one that was called off once does not come back.

import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

type Root = Document | ShadowRoot
type Point = Pick<MouseEvent, "clientX" | "clientY">

export const rootOf = (element: Element) => element.getRootNode() as Root

/** What a press is for: the element, and what it is called, because an element may stand for something else later. */
export type Target = { readonly element: Element; readonly name: string }

/** What a control is called for a screen reader. */
export function nameOf(element: Element): string {
  const ids = element.getAttribute("aria-labelledby")?.split(" ") ?? []
  const texts = ids.map((id) => rootOf(element).getElementById(id)?.textContent?.trim())
  return texts.join(" ") || (element.getAttribute("aria-label") ?? element.textContent!.trim())
}

const isSame = (one: Target | undefined, other: Target | undefined) =>
  one !== undefined && one.element === other?.element && one.name === other.name

export type HeldPress = {
  /** Whether this click ends the press where it began. The next one begins anew. */
  counts(click: MouseEvent): boolean
  end(): void
}

/**
 * Watches the pointer around `area`. `find` gives what a press on an element is for, as the page is now: nothing
 * for what is disabled. `isEnd` asks where it may end, which may be more than where it begins.
 */
export function heldPress(
  area: Element,
  find: (at: Element, isEnd: boolean) => Target | undefined,
): HeldPress {
  const root = rootOf(area)
  let held: Target | undefined
  let point: Point | undefined
  /** Whether the pointer is over it, where it was the last time. */
  let isOver = false

  const under = (point: Point) => {
    const at = root.elementFromPoint(point.clientX, point.clientY)
    return at ? find(at, true) : undefined
  }

  /** The page has changed under the pointer. */
  const changes = new MutationObserver(() => {
    const isThere = held !== undefined && held.element.isConnected && isSame(held, find(held.element, true))
    if (!isThere || (isOver && !isSame(held, under(point!)))) drop()
  })

  function drop() {
    changes.disconnect()
    held = undefined
  }

  const ends = (["pointerdown", "pointermove", "pointerup", "pointercancel"] as const).map((type) =>
    on(
      root as Document,
      type,
      (event) => {
        if (type === "pointerdown") {
          drop()
          const at = event.composedPath()[0]
          held = event.isPrimary && at && "closest" in at ? find(at as Element, false) : undefined
          if (held)
            changes.observe(root, { subtree: true, childList: true, characterData: true, attributes: true })
        }
        if (!held) return
        point = event
        isOver = isSame(held, under(point))
        if (type === "pointercancel" || (type === "pointerup" && !isOver)) drop()
      },
      { capture: true },
    ),
  )

  return {
    counts(click) {
      const it = held
      drop()
      return isSame(it, under(click))
    },
    end() {
      drop()
      ends.forEach((end) => end())
    },
  }
}

function refuse(event: Event): void {
  event.preventDefault()
  event.stopImmediatePropagation()
}

/** For an element around Buttons that may change while one of them is held. */
export const keepsPress: Attachment<HTMLElement> = (area) => {
  function buttonAt(at: Element): Target | undefined {
    const element = at.closest("[data-pressable]")
    if (!element || !area.contains(element)) return undefined
    return element.matches(":disabled, [aria-disabled=true]") ? undefined : { element, name: nameOf(element) }
  }
  const press = heldPress(area, buttonAt)
  /** What a key went down on. */
  let keyed: Target | undefined

  const early = { capture: true }
  const ends = [
    on(
      area,
      "click",
      (event) => {
        // One that a key, a script or a screen reader has made has no count.
        if (event.detail > 0 && buttonAt(event.target as Element) && !press.counts(event)) refuse(event)
      },
      early,
    ),
    // A key that is held presses again and again, and Space presses when it is let go.
    ...(["keydown", "keyup"] as const).map((type) =>
      on(
        area,
        type,
        (event) => {
          if (event.key !== "Enter" && event.key !== " ") return
          const now = buttonAt(event.target as Element)
          if (type === "keydown" && !event.repeat) keyed = now
          else if (now && !isSame(keyed, now)) refuse(event)
          if (type === "keyup") keyed = undefined
        },
        early,
      ),
    ),
    press.end,
  ]
  return () => ends.forEach((end) => end())
}
