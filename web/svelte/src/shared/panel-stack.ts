// The open panels from the bottom to the top, and which of them hears of Escape and of a press outside:
// one key and one press close one panel, the topmost.
//
//   $effect(() => (open ? panelStack.add({ kind: "panel", element, … }) : undefined))

import { on } from "svelte/events"
import { createSubscriber } from "svelte/reactivity"

import { focusedAround } from "./keep-focus"
import { holds, isShadow, rootsOf } from "./roots"
import { isOnScrollBar } from "./scroll-bar"

/** From the bottom to the top, as section 2 of the components has them. */
const KINDS = ["dialog", "panel", "tooltip", "toast"] as const

export type PanelKind = (typeof KINDS)[number]

export type OpenPanel = {
  readonly kind: PanelKind
  /** The rest of the page takes no input while it is open. */
  readonly isModal?: boolean | undefined
  /** The element that holds the panel. What opens from inside the panel stands in it too. */
  readonly element: HTMLElement
  /** What belongs to the panel and stands outside of it. A press on its trigger is no press outside. */
  readonly trigger?: (() => Element | undefined) | undefined
  /** Without it, Escape goes to the panel below. */
  readonly onEscape?: (() => void) | undefined
  /** Without it, a press outside goes to the panel below, as from a tooltip. */
  readonly onPressOutside?: (() => void) | undefined
  /** Brings it to the front again, because a panel that belongs below it has come later. */
  readonly raise?: (() => void) | undefined
}

/** One that opens from inside another stands above that, whatever its kind is. */
function withOne(panels: readonly OpenPanel[], one: OpenPanel): OpenPanel[] {
  const rank = ({ kind }: OpenPanel) => KINDS.indexOf(kind)
  const above = panels.findLastIndex((other) => rank(other) <= rank(one) || holds(other.element, one.element))
  // On a page that starts with both of them open, the inner one comes first.
  const inside = panels.findIndex((other) => holds(one.element, other.element))
  const at = inside < 0 ? above + 1 : Math.min(above + 1, inside)
  return panels.toSpliced(at, 0, one)
}

let open: readonly OpenPanel[] = []
const followers = new Set<() => void>()
const follow = createSubscriber((update) => {
  followers.add(update)
  return () => followers.delete(update)
})

function set(panels: readonly OpenPanel[]): void {
  open = panels
  for (const update of followers) update()
}

/** When each panel came to the front of the screen: the later, the further in front. */
const shown = new WeakMap<HTMLElement, number>()
let latest = 0
const checkRoot = new WeakMap<HTMLElement, () => void>()
function cameForward(element: HTMLElement): void {
  shown.set(element, ++latest)
  checkRoot.get(element)?.()
}
const lastShown = ({ element }: OpenPanel) => shown.get(element) ?? 0

function raise(panel: OpenPanel): void {
  panel.raise?.()
  cameForward(panel.element)
}

/** The screen has them in the order of the stack. Only what lies too far behind comes to the front again. */
function arrange(): void {
  let below = 0
  for (const panel of open) {
    if (lastShown(panel) < below) raise(panel)
    below = lastShown(panel)
  }
}

/**
 * The panels of all windows of this page. Only a browser adds to it, so on a server it is empty for
 * everybody. What reads it on a page follows it.
 */
export const panelStack = {
  get panels(): readonly OpenPanel[] {
    follow()
    return open
  },

  /** Whether a modal panel is open, wherever it stands. */
  get hasModal(): boolean {
    follow()
    return open.some(({ isModal }) => isModal)
  },

  /** Puts a panel into its place. What it gives back takes the panel out again. */
  add(panel: OpenPanel): () => void {
    set(withOne(open, panel))
    // One that the stack does not know has just been shown. One that turns round lies where it was, maybe
    // behind another one that is still on its way out.
    if (!shown.has(panel.element)) cameForward(panel.element)
    else if (lastShown(panel) < latest) raise(panel)
    arrange()
    let root = panel.element.getRootNode()
    let deafen = listen(panel)
    // Moving into another root changes where a press can be heard, not when the panel opened.
    checkRoot.set(panel.element, () => {
      const next = panel.element.getRootNode()
      if (next === root) return
      root = next
      const previous = deafen
      deafen = listen(panel)
      previous()
    })
    return () => {
      set(open.filter((other) => other !== panel))
      checkRoot.delete(panel.element)
      deafen()
    }
  },

  /** An element has been shown again after the application moved it, and lies in front of all others. */
  showed(element: HTMLElement): void {
    cameForward(element)
    arrange()
  },
}

type Listening = { panels: number; end: AbortController; hearInRoot: (event: PointerEvent) => void }

/** Every window with an open panel listens once, however many are open in it. */
const listening = new Map<Window, Listening>()

function listen(panel: OpenPanel): () => void {
  const window = panel.element.ownerDocument.defaultView!
  let now = listening.get(window)
  if (!now) {
    const end = new AbortController()
    listening.set(window, (now = { panels: 0, end, hearInRoot: hear(window, end.signal) }))
  }
  const { end, hearInRoot } = now
  now.panels++
  const ends = shadowsAround(panel).map((root) =>
    on(root, "pointerdown", (event) => hearInRoot(event as PointerEvent), { capture: true }),
  )
  return () => {
    ends.forEach((end) => end())
    if (--now.panels > 0) return
    listening.delete(window)
    end.abort()
  }
}

/** The shadow roots in which a panel and its trigger stand. Only there does an event tell of what is in them. */
const shadowsAround = (panel: OpenPanel): ShadowRoot[] => [
  ...new Set([panel.element, triggerOf(panel)].map((one) => one.getRootNode()).filter(isShadow)),
]

const triggerOf = ({ element, trigger }: OpenPanel): Element => trigger?.() ?? element

/** Whether an event is in a shadow root, or in what holds it, and nobody can tell which from out here. */
const isVeiled = (root: ShadowRoot, path: EventTarget[]): boolean =>
  !path.includes(root) && rootsOf(root).some((one) => isShadow(one) && path.includes(one.host))

/** Gives what a shadow root around a panel tells of each press in it. */
function hear(window: Window, signal: AbortSignal): (event: PointerEvent) => void {
  const topmost = (takes: "onEscape" | "onPressOutside") =>
    open.findLast((panel) => panel[takes] && panel.element.ownerDocument.defaultView === window)

  /** What has gone down, until it is known whether it is outside of the panel that was on top then. */
  let press: { id: number; isMouse: boolean; panel: OpenPanel } | undefined

  /** One press closes one panel. Meanwhile that may have closed, or another one opened: it meant neither. */
  function closeFor(panel: OpenPanel): void {
    press = undefined
    if (panel === topmost("onPressOutside")) panel.onPressOutside!()
  }

  /** Looks at a press where the event comes by. A mouse closes as soon as it is certain that it is outside. */
  function look(event: PointerEvent): void {
    if (press?.id !== event.pointerId) return
    const { panel, isMouse } = press
    const path = event.composedPath()
    const isInside = path.includes(panel.element) || path.includes(triggerOf(panel))
    if (isInside || isOnScrollBar(event)) press = undefined
    // What a closed root holds may be the panel itself. The listener in there sees that a moment later.
    else if (isMouse && !shadowsAround(panel).some((root) => isVeiled(root, path))) closeFor(panel)
  }

  /** The press was on what holds a closed root, so nobody in there has heard of it. */
  function ends(): void {
    if (press?.isMouse) closeFor(press.panel)
  }

  const heard = { capture: true, signal }
  window.addEventListener(
    "pointerdown",
    (event) => {
      const isMouse = event.pointerType === "mouse"
      if (!isMouse && !event.isPrimary) return
      const panel = topmost("onPressOutside")
      press = panel && { id: event.pointerId, isMouse, panel }
      look(event)
    },
    heard,
  )
  window.addEventListener("pointerdown", ends, { signal })
  // The application may have stopped that event on its way.
  window.addEventListener("mousedown", ends, heard)
  // A finger may be about to scroll the page, and the browser then takes it over.
  window.addEventListener(
    "pointerup",
    ({ pointerId }) => {
      if (press?.id === pointerId) closeFor(press.panel)
    },
    heard,
  )
  window.addEventListener(
    "pointercancel",
    ({ pointerId }) => {
      if (press?.id === pointerId) press = undefined
    },
    heard,
  )

  // Of a press into a frame nobody here hears, but the window loses the focus to it. A key may do so too.
  let isTabbing = false
  let asks: number | undefined
  const rests = () => void (isTabbing = false)
  window.addEventListener("keydown", ({ key }) => void (isTabbing = key === "Tab"), heard)
  window.addEventListener("keyup", rests, heard)
  window.addEventListener("focus", rests, { signal })
  window.addEventListener(
    "blur",
    () => {
      const panel = topmost("onPressOutside")
      if (!panel || isTabbing) return
      window.clearTimeout(asks)
      // Firefox does not know yet who has the focus.
      asks = window.setTimeout(() => {
        let there = focusedAround(panel.element)
        while (there?.shadowRoot?.activeElement) there = there.shadowRoot.activeElement
        const isFrame = there?.localName === "iframe"
        if (isFrame && !holds(panel.element, there) && !holds(triggerOf(panel), there)) closeFor(panel)
      })
    },
    { signal },
  )
  signal.addEventListener("abort", () => asks !== undefined && window.clearTimeout(asks))

  // What stands in the panel gets the key first, and may need it for itself.
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return
      // An input method has a word in work. Safari ends that first, and then only the number of the key says so.
      if (event.isComposing || event.keyCode === 229) return
      const panel = topmost("onEscape")
      if (!panel) return
      event.preventDefault()
      panel.onEscape!()
    },
    { signal },
  )
  return look
}
