<script lang="ts">
  // A row of entries that scrolls sideways when it does not fit, and keeps in view the entry with the focus
  // and the one that `kept` gives. It reaches out of what it stands in by as much as a focus line does, so
  // that it cuts none off. Its gap and its corners are those of what it stands in.
  import { untrack, type Snippet } from "svelte"

  type Props = {
    /** The entry to keep in view. The row looks for it again when what this reads changes. */
    kept?: (() => HTMLElement | undefined) | undefined
    /** All entries equally wide, over the whole width. */
    stretch: boolean
    children: Snippet
  }

  let { kept, stretch, children }: Props = $props()

  let area: HTMLElement

  function show(entry: HTMLElement) {
    const [seen, box] = [area.getBoundingClientRect(), entry.getBoundingClientRect()]
    /** For the focus line. */
    const room = parseFloat(getComputedStyle(area).paddingLeft)
    const before = box.left - room - seen.left
    const behind = box.right + room - seen.right
    if (before < 0) area.scrollLeft += before
    else if (behind > 0) area.scrollLeft += Math.min(behind, before)
  }

  $effect(() => {
    const entry = kept?.()
    if (entry) untrack(() => show(entry))
  })

  /** A press beside an entry, or on a disabled one, would give the area itself the focus. */
  function focus({ target }: FocusEvent) {
    if (target === area) area.blur()
    else show(target as HTMLElement)
  }
</script>

<!-- Without a `tabindex`, a browser may take an area that scrolls into the order of Tab. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div bind:this={area} class="area" tabindex="-1" onfocusin={focus}>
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

    /* Each entry is as wide as the widest one, or gets an equal share of more. */
    .shares {
      display: grid;
      flex: none;
      grid-auto-columns: 1fr;
      grid-auto-flow: column;
      width: max-content;
      min-width: 100%;
      gap: inherit;
    }
  }
</style>
