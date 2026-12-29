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
  let row: HTMLElement

  function show(entry: HTMLElement) {
    const [seen, box] = [area.getBoundingClientRect(), entry.getBoundingClientRect()]
    /** For the focus line. */
    const room = parseFloat(getComputedStyle(row).paddingLeft)
    const before = box.left - room - seen.left
    const behind = box.right + room - seen.right
    if (before < 0) area.scrollLeft += before
    else if (behind > 0) area.scrollLeft += Math.min(behind, before)
  }

  $effect(() => {
    const entry = kept?.()
    if (entry) untrack(() => show(entry))
  })

  /** The area itself takes no focus, neither with Tab nor with a press beside an entry or on a disabled one. */
  function press(event: MouseEvent) {
    if (!(event.target as Element).closest("button:enabled")) event.preventDefault()
  }

  function focus({ target }: FocusEvent) {
    if (target !== area) show(target as HTMLElement)
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_static_element_interactions -->
<div bind:this={area} class="area" tabindex="-1" onmousedown={press} onfocusin={focus}>
  <div bind:this={row} class={["row", { stretch }]}>{@render children()}</div>
</div>

<style>
  @layer pickman {
    .area {
      /* The focus line of an entry: a gap of 2 and a line of 2. */
      --pm-scroll-row-out: var(--pm-space-s4);
      flex: 1;
      min-width: 0;
      margin: calc(-1 * var(--pm-scroll-row-out));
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

    .row {
      display: flex;
      box-sizing: border-box;
      width: max-content;
      padding: var(--pm-scroll-row-out);
      gap: inherit;
    }

    /* Each entry is as wide as the widest one, or gets an equal share of more. */
    .row.stretch {
      display: grid;
      grid-auto-columns: 1fr;
      grid-auto-flow: column;
      min-width: 100%;
    }
  }
</style>
