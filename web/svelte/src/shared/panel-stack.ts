// The open panels from the bottom to the top, and which of them hears of Escape and of a press outside:
// one key and one press close one panel, the topmost.
//
//   $effect(() => (open ? panelStack.add({ kind: "panel", element, … }) : undefined))

import { createSubscriber } from "svelte/reactivity"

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
  const above = panels.findLastIndex(
    (other) => rank(other) <= rank(one) || other.element.contains(one.element),
  )
  // On a page that starts with both of them open, the inner one comes first.
  const inside = panels.findIndex((other) => one.element.contains(other.element))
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
const cameForward = (element: HTMLElement) => void shown.set(element, ++latest)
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
    const deafen = listen(panel.element.ownerDocument.defaultView!)
    return () => {
      set(open.filter((other) => other !== panel))
      deafen()
    }
  },

  /** An element has been shown again after the application moved it, and lies in front of all others. */
  showed(element: HTMLElement): void {
    cameForward(element)
    arrange()
  },
}

/** Every window with an open panel listens once, however many are open in it. */
const listening = new Map<Window, { panels: number; end: AbortController }>()

function listen(window: Window): () => void {
  const now = listening.get(window) ?? { panels: 0, end: new AbortController() }
  if (now.panels++ === 0) {
    listening.set(window, now)
    hear(window, now.end.signal)
  }
  return () => {
    if (--now.panels > 0) return
    listening.delete(window)
    now.end.abort()
  }
}

function hear(window: Window, signal: AbortSignal): void {
  const topmost = (takes: "onEscape" | "onPressOutside") =>
    open.findLast((panel) => panel[takes] && panel.element.ownerDocument.defaultView === window)

  /** A finger that is down, what it went down on, and the panel that was on top then. */
  let finger: { id: number; path: EventTarget[]; panel: OpenPanel | undefined } | undefined

  function press(panel: OpenPanel | undefined, path: EventTarget[]): void {
    if (!panel || path.includes(panel.element)) return
    const trigger = panel.trigger?.()
    if (!trigger || !path.includes(trigger)) panel.onPressOutside!()
  }

  window.addEventListener(
    "pointerdown",
    (event) => {
      const [panel, path] = [topmost("onPressOutside"), event.composedPath()]
      if (event.pointerType === "mouse") return press(panel, path)
      // It may be about to scroll the page, and the browser then takes it over.
      if (event.isPrimary) finger = { id: event.pointerId, path, panel }
    },
    { capture: true, signal },
  )
  window.addEventListener(
    "pointerup",
    ({ pointerId }) => {
      const lifted = finger
      if (lifted?.id !== pointerId) return
      finger = undefined
      // Meanwhile that one may have closed, or another one opened. The finger meant neither.
      if (lifted.panel === topmost("onPressOutside")) press(lifted.panel, lifted.path)
    },
    { capture: true, signal },
  )
  window.addEventListener(
    "pointercancel",
    ({ pointerId }) => {
      if (finger?.id === pointerId) finger = undefined
    },
    { capture: true, signal },
  )

  // What stands in the panel gets the key first, and may need it for itself.
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || event.isComposing) return
      const panel = topmost("onEscape")
      if (!panel) return
      event.preventDefault()
      panel.onEscape!()
    },
    { signal },
  )
}
