<script lang="ts">
  // The pill behind the chosen entry of a row, and what stands in the entry a second time, in the colour
  // that it has on the pill. While the pill passes, each entry shows as much of that as lies inside the
  // pill, so the text changes its colour exactly at the edge.
  //
  // It lies over the text of the entry itself and covers it. So an entry is a positioned element, and the
  // row around it an `isolation: isolate`.
  import { untrack, type Snippet } from "svelte"

  import type { Transition } from "../behavior/spring"
  import { moving } from "../theme/moving"
  import type { Gliding } from "./glide.svelte"

  type Props = {
    value: string
    isChosen: boolean
    /** The one pill of a row with one choice. Without it, the entry has a pill of its own. */
    glide?: Gliding | undefined
    /** How a pill of its own comes and goes. */
    fades?: Transition | undefined
    /** The entry is dimmed. While the pill passes it does not do so as a whole. */
    isDimmed: boolean
    /** The classes of `look.css`. */
    pillClass: string
    textClass: string
    /** What stands in the entry. */
    children: Snippet
  }

  let { value, isChosen, glide, fades, isDimmed, pillClass, textClass, children }: Props = $props()

  const own = moving(
    untrack(() => Number(isChosen)),
    "look",
  )
  $effect(() => {
    if (fades) own.to(Number(isChosen), fades)
  })

  const isThere = $derived(isChosen || (glide === undefined && own.value > 0))
  const opacity = $derived(glide ? glide.first : own.value)
  /** Where the pill is in this entry while it passes. */
  const at = $derived(glide?.from(value))
  const isPassed = $derived(at !== undefined && at.left + at.width > 0 && at.right + at.width > 0)
</script>

{#if isThere}
  <span
    data-part="pill"
    class={["pill", pillClass]}
    aria-hidden="true"
    style:left={at && `${at.left}px`}
    style:right={at && "auto"}
    style:width={at && `${at.width}px`}
    style:opacity={opacity === 1 ? undefined : opacity}
  ></span>
{/if}
{#if at ? isPassed : isThere}
  <span
    data-part="chosenText"
    class={["text", textClass]}
    aria-hidden="true"
    style:clip-path={at && `inset(0px ${at.right}px 0px ${at.left}px round var(--pm-radius-full))`}
    style:opacity={at && isDimmed ? "var(--pm-opacity-disabled)" : opacity === 1 ? undefined : opacity}
  >
    {@render children()}
  </span>
{/if}

<style>
  @layer pickman {
    .pill,
    .text {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    .pill {
      z-index: 1;
    }

    .text {
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: center;
      padding-inline: inherit;
      gap: inherit;
    }
  }
</style>
