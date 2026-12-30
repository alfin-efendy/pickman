// Where a panel stands: beside its trigger, as section 2 of the components says. The stylesheet does all of
// it, so it holds on a page without scripts too, and a panel follows its trigger without a listener.
//
//   <div style:anchor-name={trigger.anchor}>…</div>
//   <Panel place={placed(trigger, side, align)} …>
//
// Two elements stand around the panel. The outer one reaches from the trigger to the edge of the window, and
// goes to the other side when there is more room. The inner one keeps the panel in the window: when the
// outer one is too short for it, it reaches out of that at the end where the trigger is.

import "./placed.css"

import type { HTMLAttributes } from "svelte/elements"

export type Side = "top" | "right" | "bottom" | "left"
export type Align = "start" | "center" | "end"

/** What a panel stands beside. */
export type Trigger = {
  /** The name that its element has as `anchor-name`, such as `--pm-popover-c1`. */
  readonly anchor: string
  readonly element: HTMLElement | undefined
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
  /** For the outer one of the two elements. */
  readonly box: HTMLAttributes<HTMLElement>
  /** Looks where the outer one stands now. Only a browser with scripts can tell. */
  growth(box: HTMLElement): Growth
}

const OPPOSITE = { top: "bottom", right: "left", bottom: "top", left: "right" } as const
const SHARE = { start: "0%", center: "50%", end: "100%" } as const
const TURNED = { start: "100%", center: "50%", end: "0%" } as const

const middleOf = ({ left, top, right, bottom }: DOMRect) => ({ x: (left + right) / 2, y: (top + bottom) / 2 })

/** The side on which a box stands, of the two that it may have. */
function sideOf(box: HTMLElement, trigger: HTMLElement, asked: Side): Side {
  const [there, here] = [middleOf(box.getBoundingClientRect()), middleOf(trigger.getBoundingClientRect())]
  if (asked === "top" || asked === "bottom") return there.y < here.y ? "top" : "bottom"
  return there.x < here.x ? "left" : "right"
}

/** The place beside a trigger. */
export function placed(trigger: Trigger, side: Side, align: Align): Place {
  return {
    box: {
      class: "pm-placed",
      "data-side": side,
      "data-align": align,
      style: `position-anchor: ${trigger.anchor}`,
    } as HTMLAttributes<HTMLElement>,
    growth(box) {
      const now = trigger.element ? sideOf(box, trigger.element, side) : side
      const edge = OPPOSITE[now]
      const isBeside = now === "left" || now === "right"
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
  }
}
