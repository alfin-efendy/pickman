// Where a panel stands: beside its trigger, as section 2 of the components says. The stylesheet does it, with
// anchors, so it holds on a page without scripts too.
//
//   <div style:anchor-name={trigger.anchor}>…</div>
//   <Panel place={placed(trigger, side, align)} …>
//
// With scripts the panel stands beside a mark that lies over the trigger in the top layer. A browser works out
// the room beside an anchor once, and only moves the panel along while the page scrolls: it would leave the
// window, and in Firefox 162 the room is wrong on every page that has scrolled. The mark never scrolls.
//
// Two elements stand around the panel. The outer one, the box, reaches from the trigger to the edge of the
// window, and goes to the other side when only that has room. The inner one keeps the panel in the window:
// where the box is too short for it, it reaches out of that at the end where the trigger is.

import "./placed.css"

import type { HTMLAttributes } from "svelte/elements"

import { windowAround, zoomOf } from "./lengths"
import { whereabouts } from "./whereabouts"

export type Side = "top" | "right" | "bottom" | "left"
export type Align = "start" | "center" | "end"

/** What a panel stands beside. */
export type Trigger = {
  /** The name that its element has as `anchor-name`, such as `--pm-popover-c1`. */
  readonly anchor: string
  readonly element: HTMLElement | undefined
  /** What the user sees of it, if that is another element: once it cannot be seen, the trigger has gone. */
  readonly control?: HTMLElement | undefined
}

/** How a panel moves: away from its trigger, and out of the point that lies nearest to it. */
export type Growth = {
  /** Which way is away: 1 to the right or down, -1 to the left or up. */
  readonly x: -1 | 0 | 1
  readonly y: -1 | 0 | 1
  /** The `transform-origin`. */
  readonly origin: string
  /** The side on which the panel really stands. */
  readonly side?: Side | undefined
}

/** What `Panel` asks of a place. A panel that stands beside nothing has one of its own. */
export type Place = {
  /** For the box that holds the panel. */
  readonly box: HTMLAttributes<HTMLElement>
  /** Looks where the box stands now. Only a browser with scripts can tell. */
  growth(box: HTMLElement): Growth
  /**
   * Keeps the layer, which stands around the box in the top layer, over what the panel stands beside, and calls
   * `moved` each time that this has gone elsewhere. `there` hears each time whether it can still be seen.
   */
  follow?(layer: HTMLElement, moved: () => void, there?: (isThere: boolean) => void): () => void
  /** Settles anew where the panel stands. Called when the room around it or its content has changed. */
  settle?(box: HTMLElement, panel: HTMLElement): void
}

const OPPOSITE = { top: "bottom", right: "left", bottom: "top", left: "right" } as const
const SHARE = { start: "0%", center: "50%", end: "100%" } as const
const TURNED = { start: "100%", center: "50%", end: "0%" } as const

const middleOf = ({ left, top, right, bottom }: DOMRect) => ({ x: (left + right) / 2, y: (top + bottom) / 2 })

/** The side on which a box stands, of the two that it may have. */
function sideOf(box: HTMLElement, trigger: DOMRect, asked: Side): Side {
  const [there, here] = [middleOf(box.getBoundingClientRect()), middleOf(trigger)]
  if (asked === "top" || asked === "bottom") return there.y < here.y ? "top" : "bottom"
  return there.x < here.x ? "left" : "right"
}

/** Whether a user can see it, or could scroll to it. */
const isThere = (element: HTMLElement) =>
  element.isConnected && element.checkVisibility({ visibilityProperty: true })

/** The place beside a trigger. */
export function placed(trigger: Trigger, side: Side, align: Align): Place {
  /** Works out anew where all of it stands, and says whether something has changed. */
  let arrange: ((at?: DOMRect) => boolean) | undefined
  // What the browser found beside the mark belongs to these bounds, even if the trigger has moved again.
  let marked: DOMRect | undefined
  const isBeside = side === "left" || side === "right"

  /**
   * To find a side, and in WebKit with each change around it, a browser draws the panel in its full height for a
   * moment. Where it scrolls, it then forgets how far. So the script finds out by itself that a panel is too long
   * for both sides, and says on which one it stands and how high it is there.
   */
  function wholeSide(
    box: HTMLElement,
    trigger: { top: number; bottom: number },
    window: number,
    isIn: boolean,
  ) {
    if (isBeside) return
    const panel = box.firstElementChild!.firstElementChild!
    const { marginTop, marginBottom } = getComputedStyle(panel)
    const { scrollPaddingTop, scrollPaddingBottom } = getComputedStyle(box)
    const [top, bottom] = [parseFloat(scrollPaddingTop), window - parseFloat(scrollPaddingBottom)]
    const room = {
      top: (isIn ? Math.min(trigger.top, bottom) : trigger.top) - top,
      bottom: bottom - (isIn ? Math.max(trigger.bottom, top) : trigger.bottom),
    }
    const needs = panel.scrollHeight + parseFloat(marginTop) + parseFloat(marginBottom)
    if (needs <= Math.max(room.top, room.bottom)) return
    const other = OPPOSITE[side] as "top" | "bottom"
    const stands = room[other] > room[side as "top" | "bottom"] ? other : (side as "top" | "bottom")
    return { side: stands, height: room[stands] }
  }

  return {
    box: {
      class: "pm-placed",
      "data-side": side,
      "data-align": align,
      // Until a script has seen where it really stands.
      "data-stands": side,
      style: `--pm-panel-trigger: ${trigger.anchor}`,
    } as HTMLAttributes<HTMLElement>,

    growth(box) {
      const at = marked ?? trigger.element?.getBoundingClientRect()
      const now = at ? sideOf(box, at, side) : side
      const edge = OPPOSITE[now]
      const isFromRight = !isBeside && getComputedStyle(box).direction === "rtl"
      const along = (isFromRight ? TURNED : SHARE)[align]
      const way = now === "right" || now === "bottom" ? 1 : -1
      return {
        x: isBeside ? way : 0,
        y: isBeside ? 0 : way,
        origin: isBeside ? `${edge} ${along}` : `${along} ${edge}`,
        side: now,
      }
    },

    follow(layer, moved, there) {
      const { element, anchor } = trigger
      if (!element) return () => {}
      const box = layer.firstElementChild as HTMLElement
      const room = box.firstElementChild as HTMLElement
      const mark = `${anchor}-mark`
      layer.style.setProperty("anchor-name", mark)
      layer.style.setProperty("--pm-panel-mark", mark)
      let last = ""

      // It reads everything before it writes anything, so a page that scrolls is laid out once for each frame.
      arrange = (at = element.getBoundingClientRect()) => {
        // While it is hidden it is nowhere.
        if (!room.firstElementChild?.isConnected || element.getClientRects().length === 0) return false
        const [zoom, window] = [zoomOf(layer), windowAround(layer)]
        if (!window) return false
        marked = at
        const isIn =
          at.bottom > 0 && at.top < window.height * zoom && at.right > 0 && at.left < window.width * zoom
        const lengths = {
          left: at.left / zoom,
          top: at.top / zoom,
          width: at.width / zoom,
          height: at.height / zoom,
          "--pm-panel-window-width": window.width,
          "--pm-panel-window-height": window.height,
        }
        const whole = wholeSide(box, { top: lengths.top, bottom: at.bottom / zoom }, window.height, isIn)
        const { scrollPadding } = getComputedStyle(box)
        const now = JSON.stringify([lengths, isIn, whole, scrollPadding])
        if (now === last) return false
        last = now
        for (const [name, length] of Object.entries(lengths)) layer.style.setProperty(name, `${length}px`)
        layer.toggleAttribute("data-trigger-in-window", isIn)
        if (whole) box.setAttribute("data-whole", whole.side)
        else box.removeAttribute("data-whole")
        room.style.gridTemplateRows = whole ? `minmax(0, ${whole.height}px)` : ""
        return true
      }

      const stop = whereabouts(element, layer, (at) => {
        there?.(isThere(trigger.control ?? element))
        if (arrange!(at)) moved()
      })
      return () => {
        arrange = undefined
        stop()
      }
    },

    settle: () => void arrange?.(),
  }
}
