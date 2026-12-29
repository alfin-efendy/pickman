<script lang="ts">
  // A row of entries that scrolls sideways when it does not fit. It brings an entry into view that gets the
  // focus, a key or the choice, whichever came last, and keeps it there when a size changes. What the user
  // has scrolled away since stays away.
  //
  // It reaches out of what it stands in by as much as a focus line does, so that it cuts none off. Its gap
  // and its corners are those of what it stands in.
  import { onDestroy, untrack, type Snippet } from "svelte"

  import { isForGroup } from "./entries"

  type Props = {
    /** The values of the entries. */
    values: readonly string[]
    /** The value of the chosen entry, where only one can be. */
    chosen: string | undefined
    elementOf: (value: string) => HTMLElement | undefined
    /** All entries equally wide, over the whole width. */
    stretch: boolean
    /** Its gap once more, as a length of CSS: no stylesheet can reckon with one that is inherited. */
    gap: string
    children: Snippet
    /** The element that scrolls. */
    area?: HTMLElement | undefined
  }

  let { values, chosen, elementOf, stretch, gap, children, area = $bindable() }: Props = $props()

  /** The one that was brought into view last. */
  let shown: HTMLElement | undefined
  let isInView = false

  /** How far the row has to scroll until an entry is in view with its focus line. */
  function missing(entry: HTMLElement): number {
    const [seen, box] = [area!.getBoundingClientRect(), entry.getBoundingClientRect()]
    const room = parseFloat(getComputedStyle(area!).paddingLeft)
    const before = box.left - room - seen.left
    const behind = box.right + room - seen.right
    return before < 0 ? before : Math.max(0, Math.min(behind, before))
  }

  function show(entry: HTMLElement | undefined) {
    if (!area || !entry?.isConnected) return
    shown = entry
    manual = false
    isInView = true
    const by = missing(entry)
    if (by !== 0) area.scrollLeft += by
    intended = area.scrollLeft
  }

  /** The choice that the row has heard of. */
  let known: string | undefined
  const now = $derived(chosen)
  $effect(() => {
    const value = now
    untrack(() => {
      if (value !== known && value !== undefined) show(elementOf(value))
      known = value
    })
  })

  // A browser scrolls by itself to what gets the focus, WebKit only with its next frame, and tells so with the one
  // after that. It comes after a choice in the same moment and is not the user's hand.
  let asked = 0
  function settle(frames: number) {
    cancelAnimationFrame(asked)
    asked = frames === 0 ? 0 : requestAnimationFrame(() => settle(frames - 1))
  }
  onDestroy(() => asked !== 0 && settle(0))

  let intended = 0
  let manual = false
  function byHand() {
    manual = true
  }

  function scrolled() {
    if (!area) return
    // Only a scroll that reveals the focused entry can be the browser catching up. Restore the latest
    // position, including a scroll away from the focus in the very same frame.
    const focused = !manual && asked !== 0 && area.querySelector(":focus")
    manual = false
    if (focused && area.scrollLeft !== intended) {
      const box = focused.getBoundingClientRect()
      const room = area.getBoundingClientRect()
      if (box.left >= room.left - 1 && box.right <= room.right + 1) area.scrollLeft = intended
    }
    intended = area.scrollLeft
    // Not every browser scrolls by less than 1 px.
    isInView = shown !== undefined && Math.abs(missing(shown)) <= 1
  }

  /** The entry that is still the active one here while the user is in another window. */
  let left: EventTarget | null = null
  function blur({ target }: FocusEvent) {
    const { activeElement } = area!.getRootNode() as Document | ShadowRoot
    left = activeElement === target ? target : null
  }

  /** It hears of the focus before the entry does, whose application may choose another one then. */
  function focus({ target }: FocusEvent) {
    // A press beside an entry, or on a disabled one, would give the area itself the focus.
    if (target === area) return area!.blur()
    if (target === left) return
    known = now
    show(target as HTMLElement)
    settle(3)
  }

  /** A key that leads nowhere else, as Home on the first entry. */
  function key(event: KeyboardEvent) {
    const isOne = ["ArrowLeft", "ArrowRight", "Home", "End", " ", "Enter"].includes(event.key)
    const target = event.target as HTMLElement
    if (isOne && isForGroup(event) && target.matches(":focus")) show(target)
  }

  $effect(() => {
    void values
    const sizes = new ResizeObserver(() => isInView && show(shown))
    sizes.observe(area!)
    for (const value of values) {
      const entry = elementOf(value)
      if (entry) sizes.observe(entry)
    }
    return () => sizes.disconnect()
  })
</script>

<!-- Without a `tabindex`, a browser may take an area that scrolls into the order of Tab. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={area}
  class="area"
  tabindex="-1"
  style:--pm-scroll-row-gap={gap}
  style:--pm-scroll-row-count={values.length}
  onfocuscapture={focus}
  onblurcapture={blur}
  onkeydown={key}
  onwheelcapture={byHand}
  onpointerdowncapture={byHand}
  ontouchmovecapture={byHand}
  onscroll={scrolled}
>
  {#if stretch}
    <div class="shares">{@render children()}</div>
  {:else}
    {@render children()}
  {/if}
</div>

<style>
  @layer pickman {
    /* An entry that is longer than the list may take all of it with `max-width: 100%`. */
    .area {
      /* The focus line of an entry: a gap of 2 and a line of 2. */
      --pm-scroll-row-out: var(--pm-space-s4);
      display: flex;
      flex: 1;
      box-sizing: border-box;
      min-width: 0;
      margin: calc(-1 * var(--pm-scroll-row-out));
      padding: var(--pm-scroll-row-out);
      border-radius: inherit;
      gap: inherit;
      overflow: auto hidden;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
      isolation: isolate;
    }

    .area::-webkit-scrollbar {
      display: none;
    }

    .area:focus {
      outline: none;
    }

    /* Each entry is as wide as the widest one, or gets an equal share of more. None is wider than the area:
       so all of them together are at most as wide as that many areas with the gaps between them. */
    .shares {
      display: grid;
      flex: none;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      width: max-content;
      min-width: 100%;
      max-width: calc(
        var(--pm-scroll-row-count) * (100% + var(--pm-scroll-row-gap)) - var(--pm-scroll-row-gap)
      );
      gap: inherit;
    }
  }
</style>
