<script lang="ts" module>
  import type { Passage } from "../behavior/presence"

  /** What a panel does when it opens and when it closes. `away` is its way from the trigger, in px. */
  export type PanelMotion = { readonly opacity: Passage; readonly scale: Passage; readonly away: Passage }

  /** Why the user wants it closed. `gone`: what it belongs to goes, so nobody chose it. */
  export type Closing = "escape" | "outside" | "gone"
</script>

<script lang="ts">
  // The base of a panel. It is there until its exit has ended, stands in the stack, and takes the focus and
  // gives it back. What is special about a Popover, a menu or a Tooltip comes from its caller.
  //
  //   <Panel {open} {trigger} {motion} place={placed(trigger, side, align)} onClose={…} class="pm-popover-panel">
  import { onDestroy, untrack, type Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import type { HTMLAttributes } from "svelte/elements"
  import { on } from "svelte/events"

  import { Presence, startOf } from "../behavior/presence"
  import { moving } from "../theme/moving"
  import { setTightRoom } from "./cut-text"
  import { setFieldScope } from "./field-scope"
  import { asWritten } from "./as-written"
  import { setInputGroupScope } from "./input-group-scope"
  import { bringIntoView, canHaveFocus, focusedAround, keepsFocus } from "./keep-focus"
  import { windowAround, zoomOf } from "./lengths"
  import { panelAround, setPanelAround } from "./panel-around"
  import { panelStack, type PanelKind } from "./panel-stack"
  import type { Growth, Place, Trigger } from "./placed"
  import { rootsOf } from "./roots"
  import { setTriggerScope } from "./trigger-scope"

  type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
    /** Whether its owner wants it open. A panel that stands in one that leaves goes with that. */
    open: boolean
    /** Its place in the stack. */
    kind?: PanelKind
    place: Place
    motion: PanelMotion
    /** What it belongs to: a press there is no press outside. */
    trigger: Trigger
    /** The control that gets the focus back. */
    control?: HTMLElement | undefined
    /** Whether a key opened it: the focus then shows its line. Nobody knows when the application did. */
    isByKey?: boolean | undefined
    /** The user wants it closed. It stays as long as `open` says so. */
    onClose: (why: Closing) => void
    /** What has the focus when it has opened. Without it, the focus stays where it is. */
    firstFocus?: ((panel: HTMLElement) => HTMLElement) | undefined
    /** Tab has taken the focus out of it. Without it, nothing happens then. */
    onTabOut?: (() => void) | undefined
    children?: Snippet | undefined
  }

  let {
    open: wanted,
    kind = "panel",
    place,
    motion,
    trigger,
    control,
    isByKey,
    onClose,
    firstFocus,
    onTabOut,
    children,
    ...rest
  }: Props = $props()

  // What a Field, an Input Group or a trigger around the panel gives is not meant for what stands in it.
  setFieldScope({})
  setInputGroupScope(undefined)
  setTriggerScope({})
  setTightRoom(false)

  /** What a panel knows of one that stands in it, and that one of the panel around it. */
  type Other = {
    readonly isOpen: boolean
    /** The panels that stand in it, also on their way out. */
    readonly inside: Set<Other>
    /** Shows it in front of all others. */
    comeForward: () => void
    /** Shows it again when the application has moved it, the outer one first. */
    comeBack: () => void
  }
  const around = panelAround<Other>()
  const open = $derived(wanted && (around?.isOpen ?? true))
  const self: Other = {
    get isOpen() {
      return open
    },
    inside: new Set(),
    comeForward,
    comeBack,
  }
  setPanelAround(self)
  around?.inside.add(self)
  onDestroy(() => around?.inside.delete(self))

  const start = (passage: Passage) => untrack(() => startOf(passage, open))
  const { opacity: fades, scale: grows, away: goes } = untrack(() => motion)
  const opacity = moving(start(fades), "look")
  const scale = moving(start(grows), "place")
  const away = moving(start(goes), "place")
  const presence = new Presence(
    () => open,
    { mover: opacity, passage: fades },
    { mover: scale, passage: grows },
    { mover: away, passage: goes },
  )
  const phase = $derived(presence.phase)

  let layer = $state<HTMLElement>()
  let box = $state<HTMLElement>()
  let panel = $state<HTMLElement>()
  let content = $state<HTMLElement>()
  let growth = $state.raw<Growth>()

  /** It stands elsewhere now, and maybe on its other side. */
  const moved = () =>
    untrack(() => {
      if (box) growth = place.growth(box)
    })

  /** Something has changed around it or in it. */
  const settle = () =>
    untrack(() => {
      if (!box || !panel) return
      place.settle?.(box, panel)
      moved()
    })

  /** Why it closes, as long as nobody has drawn that. */
  let why: Closing | undefined
  function close(reason: Closing) {
    why = reason
    onClose(reason)
    // The application may leave it open, and close it another time for a reason of its own.
    queueMicrotask(() => (why = undefined))
  }

  /** Shows the line, shows none, or leaves it to the browser. */
  const giveFocus = (to: HTMLElement, isLined: boolean | undefined) =>
    to.focus({ preventScroll: true, ...(isLined !== undefined && { focusVisible: isLined }) } as FocusOptions)

  const hasFocus = () => layer?.contains(focusedAround(layer)) ?? false

  // Before the page changes: what leaves takes no input, and the browser would give its focus to nobody.
  $effect.pre(() => {
    if (open) return
    untrack(() => {
      if (!control || !hasFocus() || !canHaveFocus(control) || why === "gone") return
      giveFocus(control, why === undefined ? undefined : why === "escape")
      if (why === "outside") staysThere(control)
    })
  })

  let press: AbortController | undefined
  onDestroy(() => press?.abort())

  /**
   * The press outside goes on: in a moment the browser gives the focus to what was pressed, or takes it from
   * everybody when that cannot have it. Then the control has it again.
   */
  function staysThere(control: HTMLElement) {
    press?.abort()
    const { signal } = (press = new AbortController())
    const end = () => press?.abort()
    control.addEventListener(
      "focusout",
      ({ relatedTarget }) => {
        end()
        if (relatedTarget) return
        queueMicrotask(() => {
          if (focusedAround(control) === null && canHaveFocus(control)) giveFocus(control, false)
        })
      },
      { signal },
    )
    const window = control.ownerDocument.defaultView!
    for (const name of ["click", "contextmenu", "keydown", "pointerdown", "pointercancel"] as const)
      window.addEventListener(name, end, { capture: true, signal })
  }

  let wasOpen = untrack(() => open)
  $effect(() => {
    const isOpen = open
    untrack(() => {
      if (isOpen === wasOpen) return
      wasOpen = isOpen
      presence.follow()
      settle()
      const first = isOpen && panel && firstFocus?.(panel)
      if (!first) return
      giveFocus(first, isByKey)
      show(first)
    })
  })

  // Where it really stands decides which way it moves. A page that scrolls may change that on its way.
  $effect(() => {
    if (!box || phase === "open") return
    void away.value
    growth = place.growth(box)
  })

  /** A value, so that nothing else that the application changes puts it into the stack anew, on top of others. */
  const ownKind = $derived(kind)
  $effect(() => {
    if (!open || !layer) return
    const element = layer
    const kind = ownKind
    return untrack(() =>
      panelStack.add({
        kind,
        element,
        trigger: () => trigger.element,
        onEscape: () => close("escape"),
        onPressOutside: () => close("outside"),
        raise: comeForward,
      }),
    )
  })

  $effect(() => {
    if (wanted && !open) untrack(() => close("gone"))
  })

  /**
   * The browser has the panels of the page in the order in which they were shown. So this hides it and shows it
   * again, before anything is drawn, and takes along what is on its way out in it: the stack knows that no more.
   */
  function comeForward() {
    if (!layer?.isConnected) return
    const there = focusedAround(layer)
    const wasShown = layer.matches(":popover-open")
    const had = there ? { element: there as HTMLElement, isLined: there.matches(":focus-visible") } : held
    if (wasShown) layer.hidePopover()
    layer.showPopover()
    home = layer.getRootNode()
    // An element with `autofocus` takes the focus each time.
    if (had && (there || !wasShown) && focusedAround(layer) !== had.element) {
      giveFocus(had.element, had.isLined)
      // What was moved is at its start again.
      if (!wasShown) show(had.element)
    }
    for (const inner of self.inside) if (!inner.isOpen) inner.comeForward()
  }

  /** The browser shows it no more when the application moves it, as in a list that is sorted. */
  function comeBack() {
    around?.comeBack()
    if (!layer) return
    // An application can remove the layer or the panel itself while its trigger still stands on the page.
    if (!layer.isConnected || !panel?.isConnected) return there(false)
    if (layer.matches(":popover-open")) return
    comeForward()
    panelStack.showed(layer)
  }

  /** The document or the shadow root in which it stands. */
  let home = $state.raw<Node>()

  /** Nothing on the page lies over it or cuts it off there. A server and a page without scripts do without. */
  const inTopLayer: Attachment<HTMLElement> = (layer) => {
    layer.popover = "manual"
    layer.showPopover()
    home = layer.getRootNode()
  }

  // Before the page is drawn, so that nobody sees it go, and nothing takes what stands in it for hidden.
  $effect(() => {
    void home
    if (!layer) return
    const moves = new MutationObserver(comeBack)
    for (const root of rootsOf(layer)) moves.observe(root, { childList: true, subtree: true })
    return () => moves.disconnect()
  })

  /** What has the focus in it. It has it again after a move of all of it, of which not every browser tells. */
  let held: { element: HTMLElement; isLined: boolean } | undefined
  const remembersFocus: Attachment<HTMLElement> = (layer) => {
    const ends = [
      on(layer, "focusin", ({ target }) => {
        const element = target as HTMLElement
        held = { element, isLined: element.matches(":focus-visible") }
      }),
      on(layer, "focusout", ({ relatedTarget }) => {
        if (relatedTarget) return (held = undefined)
        // Chromium tells so too of what is moved, and before that has happened.
        queueMicrotask(() => {
          if (layer.matches(":popover-open") && focusedAround(layer) === null) held = undefined
        })
      }),
      on(layer, "pointerdown", () => void (held &&= { ...held, isLined: false })),
    ]
    return () => ends.forEach((end) => end())
  }

  /** Its owner hears once that the trigger has gone, and may leave it open. */
  let isToldOfLoss = false
  function there(isThere: boolean) {
    if (!open || (isThere && panel?.isConnected)) isToldOfLoss = false
    else if (!isToldOfLoss) {
      isToldOfLoss = true
      close("gone")
    }
  }

  /** An attachment, because it has to be over the trigger before the focus comes and scrolls the panel. */
  const overTrigger: Attachment<HTMLElement> = (layer) => {
    void home
    void trigger.element
    const now = place
    return untrack(() => now.follow?.(layer, moved, there))
  }

  // Not the size of its box, which this changes: the browser would tell of a loop.
  $effect(() => {
    if (!content) return
    const sizes = new ResizeObserver(settle)
    sizes.observe(content)
    return () => sizes.disconnect()
  })

  /** The keyboard on the screen covers the lower end of the window, which does not get any shorter. */
  const aboveKeyboard: Attachment<HTMLElement> = (layer) => {
    const window = layer.ownerDocument.defaultView!
    const seen = window.visualViewport
    if (!seen) return
    const look = () => {
      // A user who has zoomed in sees a piece of the window only, and that covers nothing.
      const all = seen.scale === 1 ? windowAround(layer)?.height : undefined
      const covered = all === undefined ? 0 : all - (seen.offsetTop + seen.height) / zoomOf(layer)
      layer.style.setProperty("--pm-keyboard", `${Math.max(0, covered)}px`)
      settle()
    }
    look()
    const ends = new AbortController()
    for (const name of ["resize", "scroll"]) seen.addEventListener(name, look, { signal: ends.signal })
    return () => ends.abort()
  }

  /** The Tab key is down in the panel. With Ctrl or Cmd beside it, it leads out of the page. */
  let isTabbing = false
  /** Alt and Tab lead to another window, but on a Mac to the next control: in Safari only so to a link. */
  let hasAlt = false
  function tab({ key, altKey, ctrlKey, metaKey }: KeyboardEvent) {
    isTabbing = key === "Tab" && !ctrlKey && !metaKey
    hasAlt = altKey
  }

  function leave({ relatedTarget }: FocusEvent) {
    if (!isTabbing || !open || layer?.contains(relatedTarget as Node | null)) return
    isTabbing = false
    // In another window, nothing on this page gets the focus.
    if (!hasAlt || relatedTarget) onTabOut?.()
  }

  const instead = () => (open && panel ? firstFocus?.(panel) : null)
  const show = (element: HTMLElement) => panel && bringIntoView(element, panel)
</script>

{#if phase !== "gone"}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    bind:this={layer}
    class="layer"
    inert={!open}
    onkeydown={tab}
    onkeyup={() => (isTabbing = false)}
    onfocusout={leave}
    {@attach inTopLayer}
    {@attach remembersFocus}
    {@attach overTrigger}
    {@attach aboveKeyboard}
  >
    <div
      {...place.box}
      bind:this={box}
      {@attach asWritten}
      {...growth?.side && { "data-stands": growth.side }}
    >
      <div>
        <div
          {...rest}
          bind:this={panel}
          class={["pm-panel", rest.class]}
          tabindex="-1"
          style:opacity={opacity.value === 1 ? undefined : opacity.value}
          style:scale={scale.value === 1 ? undefined : scale.value}
          style:translate={away.value === 0 || !growth
            ? undefined
            : `${growth.x * away.value}px ${growth.y * away.value}px`}
          style:transform-origin={growth?.origin}
          {@attach asWritten}
          {@attach keepsFocus(instead, show)}
        >
          <!-- Its size tells what the panel would need, also while that is lower and scrolls. -->
          <div bind:this={content}>{@render children?.()}</div>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  @layer pickman {
    /* Before the scripts it is not there. Then it lies in the top layer and draws nothing itself. */
    .layer:not([popover]) {
      display: contents;
    }

    .layer[popover] {
      box-sizing: border-box;
      position: fixed;
      inset: auto;
      margin: 0;
      padding: 0;
      overflow: visible;
      border: 0;
      background: none;
      pointer-events: none;
    }

    .pm-panel {
      min-width: 0;
      min-height: 0;
      overflow: auto;
      outline: none;
      pointer-events: auto;
      /* What the application writes around the trigger is not meant for the panel. */
      color: var(--pm-color-foreground);
      text-align: start;
      white-space: normal;
      cursor: auto;
    }
  }
</style>
