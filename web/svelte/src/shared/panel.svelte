<script lang="ts" module>
  import type { Passage } from "../behavior/presence"

  /** What a panel does when it opens and when it closes. `away` is its way from the trigger, in px. */
  export type PanelMotion = { readonly opacity: Passage; readonly scale: Passage; readonly away: Passage }

  /** Why the user wants it closed. `gone`: what it belongs to goes, so nobody chose it. */
  export type Closing = "escape" | "outside" | "tab" | "gone"
</script>

<script lang="ts">
  // The base of a panel. It is there until its exit has ended, stands in the stack, and takes the focus and
  // gives it back. What is special about a Popover, a menu or a Tooltip comes from its caller.
  //
  //   <Panel {open} {trigger} {motion} place={placed(trigger, side, align)} onClose={…} class="pm-popover-panel">
  import { getContext, onDestroy, setContext, untrack, type Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import type { HTMLAttributes } from "svelte/elements"

  import { Presence, startOf } from "../behavior/presence"
  import { moving } from "../theme/moving"
  import { setFieldScope } from "./field-scope"
  import { canHaveFocus, firstInOrder, focusedAround, keepsFocus } from "./keep-focus"
  import { panelStack, type PanelKind } from "./panel-stack"
  import type { Growth, Place, Trigger } from "./placed"
  import { setTriggerScope } from "./trigger-scope"

  type Props = Omit<HTMLAttributes<HTMLElement>, "children"> & {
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
    /** The user wants it closed. It stays as long as \`open\` says so. */
    onClose: (why: Closing) => void
    children?: Snippet | undefined
  }

  let {
    open,
    kind = "panel",
    place,
    motion,
    trigger,
    control,
    isByKey,
    onClose,
    children,
    ...rest
  }: Props = $props()

  // What a Field or a trigger around the panel gives is not meant for what stands in it.
  setFieldScope({})
  setTriggerScope({})

  /** The panel in which this one stands, if any. */
  const AROUND = "pickman panel around"
  const around = getContext<{ readonly isOpen: boolean } | undefined>(AROUND)
  setContext(AROUND, {
    get isOpen() {
      return open
    },
  })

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
  let growth = $state.raw<Growth>()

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

  // Before anything asks where it stands.
  $effect(() => (layer ? place.follow?.(layer) : undefined))

  let wasOpen = untrack(() => open)
  $effect(() => {
    const isOpen = open
    untrack(() => {
      if (isOpen === wasOpen) return
      wasOpen = isOpen
      presence.follow()
      if (isOpen && panel) giveFocus(firstInOrder(panel) ?? panel, isByKey)
    })
  })

  // Where it really stands decides which way it moves. A page that scrolls may change that on its way.
  $effect(() => {
    if (!box || phase === "open") return
    void away.value
    growth = place.growth(box)
  })

  $effect(() => {
    if (!open || !layer) return
    const element = layer
    return panelStack.add({
      kind,
      element,
      trigger: () => trigger.element,
      onEscape: () => close("escape"),
      onPressOutside: () => close("outside"),
      raise: () => {
        element.hidePopover()
        element.showPopover()
      },
    })
  })

  $effect(() => {
    if (open && around && !around.isOpen) untrack(() => close("gone"))
  })

  /** Nothing on the page lies over it or cuts it off there. A server and a page without scripts do without. */
  const inTopLayer: Attachment<HTMLElement> = (layer) => {
    layer.popover = "manual"
    layer.showPopover()
  }

  $effect(() => {
    if (!layer || !box) return
    const [top, inside] = [layer, box]
    const sizes = new ResizeObserver(() => {
      // It leaves the top layer when the application moves it, as in a list that is sorted.
      if (top.isConnected && !top.matches(":popover-open")) top.showPopover()
      growth = place.growth(inside)
    })
    sizes.observe(inside)
    return () => sizes.disconnect()
  })

  /** The keyboard on the screen covers the lower end of the window, which does not get any shorter. */
  const aboveKeyboard: Attachment<HTMLElement> = (layer) => {
    const window = layer.ownerDocument.defaultView!
    const seen = window.visualViewport
    if (!seen) return
    const look = () => {
      // A user who has zoomed in sees a piece of the window only, and that covers nothing.
      const covered = seen.scale === 1 ? window.innerHeight - seen.offsetTop - seen.height : 0
      layer.style.setProperty("--pm-keyboard", `${Math.max(0, covered)}px`)
    }
    look()
    const ends = new AbortController()
    for (const name of ["resize", "scroll"]) seen.addEventListener(name, look, { signal: ends.signal })
    return () => ends.abort()
  }

  /** The Tab key is down in the panel. With another key beside it, it leads out of the page. */
  let isTabbing = false
  const tab = ({ key, altKey, ctrlKey, metaKey }: KeyboardEvent) =>
    void (isTabbing = key === "Tab" && !altKey && !ctrlKey && !metaKey)

  /** With the focus on its way out by Tab, the panel closes and does not hold it back. */
  function leave({ relatedTarget }: FocusEvent) {
    if (!isTabbing || !open || layer?.contains(relatedTarget as Node | null)) return
    isTabbing = false
    close("tab")
  }

  const instead = () => (open && panel ? (firstInOrder(panel) ?? panel) : null)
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
    {@attach aboveKeyboard}
  >
    <div {...place.box} bind:this={box} data-stands={growth?.side}>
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
          {@attach keepsFocus(instead)}
        >
          {@render children?.()}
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
