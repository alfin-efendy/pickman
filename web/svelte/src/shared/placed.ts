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
import { on } from "svelte/events"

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
  /** For the box that holds the panel. */
  readonly box: HTMLAttributes<HTMLElement>
  /** Looks where the box stands now. Only a browser with scripts can tell. */
  growth(box: HTMLElement): Growth
  /**
   * Keeps the layer, which stands around the box in the top layer, over what the panel stands beside, and calls
   * `moved` each time that this has gone elsewhere.
   */
  follow?(layer: HTMLElement, moved: () => void): () => void
  /** Settles anew where the panel stands. Called when the room around it or its content has changed. */
  settle?(box: HTMLElement, panel: HTMLElement): void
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
      style: `position-anchor: var(--pm-panel-mark, ${trigger.anchor})`,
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

    follow(layer, moved) {
      const { element, anchor } = trigger
      if (!element) return () => {}
      const stop = whereverItGoes(element, ({ left, top, width, height }, isInWindow) => {
        for (const [name, length] of Object.entries({ left, top, width, height }))
          layer.style.setProperty(name, `${length}px`)
        layer.toggleAttribute("data-trigger-in-window", isInWindow)
        moved()
      })
      // Only now, so that the panel stands beside something at every moment.
      const mark = `${anchor}-mark`
      layer.style.setProperty("anchor-name", mark)
      layer.style.setProperty("--pm-panel-mark", mark)
      return stop
    },

    // To find a side, and in WebKit with each change around it, a browser draws the panel in its full height for
    // a moment. Where it scrolls, it then forgets how far. So a panel that is too long for both sides keeps the
    // side and the height that it has got, until this looks again.
    settle(box, panel) {
      if (side === "left" || side === "right" || !trigger.element) return
      const room = box.firstElementChild as HTMLElement
      const { scrollTop } = panel
      box.removeAttribute("data-whole")
      room.style.gridTemplateRows = ""
      if (panel.scrollHeight <= panel.clientHeight) return
      // Both are read before either is written: WebKit needs a while to settle again.
      const [stands, { height }] = [sideOf(box, trigger.element, side), room.getBoundingClientRect()]
      box.setAttribute("data-whole", stands)
      room.style.gridTemplateRows = "minmax(0, " + height + "px)"
      panel.scrollTop = scrollTop
    },
  }
}

const LENGTHS = ["left", "top", "width", "height"] as const

type Tell = (place: DOMRect, isInWindow: boolean) => void

/**
 * Tells where an element is in the window, and whether anything of it is in there, now and each time that this has
 * changed. What a bar or the keyboard covers is in the window all the same.
 */
function whereverItGoes(element: HTMLElement, tell: Tell): () => void {
  const window = element.ownerDocument.defaultView!
  let last: DOMRect | undefined
  let wasInWindow: boolean | undefined
  let leaves: IntersectionObserver | undefined

  function look() {
    // While it is hidden it is nowhere.
    if (element.getClientRects().length === 0) return
    const now = element.getBoundingClientRect()
    const isInWindow =
      now.bottom > 0 && now.top < window.innerHeight && now.right > 0 && now.left < window.innerWidth
    if (isInWindow === wasInWindow && last && LENGTHS.every((name) => last![name] === now[name])) return
    last = now
    wasInWindow = isInWindow
    tell(now, isInWindow)
    watch(now)
  }

  // It also moves when something above it grows, and no browser tells of that. But one tells when an element
  // leaves an area, and this area is just as large as the element.
  function watch({ left, top, right, bottom }: DOMRect) {
    leaves?.disconnect()
    const { clientWidth, clientHeight } = element.ownerDocument.documentElement
    const margins = [top, clientWidth - right, clientHeight - bottom, left]
    let isFirst = true
    leaves = new IntersectionObserver(
      () => {
        if (!isFirst) look()
        isFirst = false
      },
      {
        root: element.ownerDocument,
        rootMargin: margins.map((margin) => `${-Math.floor(margin)}px`).join(" "),
        threshold: [0, 0.25, 0.5, 0.75, 1],
      },
    )
    leaves.observe(element)
  }

  look()
  const sizes = new ResizeObserver(look)
  sizes.observe(element)
  const ends = [
    // Of any area in which it may stand.
    on(window, "scroll", look, { capture: true, passive: true }),
    on(window, "resize", look),
    () => sizes.disconnect(),
    () => leaves?.disconnect(),
  ]
  return () => ends.forEach((end) => end())
}
