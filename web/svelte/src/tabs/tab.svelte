<script lang="ts">
  // One tab in the list.
  import type { Gliding } from "../shared/glide.svelte"
  import IconAndLabel from "../shared/icon-and-label.svelte"
  import Pill from "../shared/pill.svelte"
  import { pressable } from "../shared/press.svelte"
  import type { TabStop } from "../shared/tab-stop.svelte"
  import type { TabsItem, TabsVariant } from "./look"

  type Props = {
    id: string
    /** The id of its panel, while that is there. */
    panel: string | undefined
    item: TabsItem
    variant: TabsVariant
    isChosen: boolean
    stop: TabStop
    glide: Gliding
    onChoose: () => void
    onKey: (event: KeyboardEvent) => void
  }

  let { id, panel, item, variant, isChosen, stop, glide, onChoose, onKey }: Props = $props()

  const value = $derived(item.value)
  const isDimmed = $derived(item.disabled === true)
  const isPassed = $derived(glide.glides)
  /** Where the mark is while it glides here. */
  const at = $derived(isChosen ? glide.from(value) : undefined)

  const press = pressable({
    get disabled() {
      return isDimmed
    },
    onPress: () => onChoose(),
  })
</script>

{#snippet inside(isCopy: boolean)}
  <IconAndLabel icon={item.icon} iconClass="pm-tabs-icon" label={item.label} {isCopy} />
{/snippet}

<button
  {id}
  data-part="tab/{item.value}"
  data-entry="item"
  {...press.control}
  type="button"
  role="tab"
  disabled={isDimmed}
  tabindex={stop.value === value ? 0 : -1}
  class={["pm-tabs-tab tab", { passed: isPassed }]}
  data-choice-selected={isChosen || undefined}
  data-state-disabled={isDimmed || undefined}
  aria-selected={isChosen}
  aria-controls={panel}
  onfocus={() => stop.enter(value)}
  onblur={stop.leave}
  onkeydown={onKey}
  {@attach (element) => glide.entry(value, element)}
>
  <span class={["own", { dimmed: isDimmed && isPassed }]}>{@render inside(false)}</span>
  {#if variant === "pill"}
    <Pill
      value={item.value}
      {isChosen}
      {glide}
      {isDimmed}
      pillClass="pm-tabs-pill"
      textClass="pm-tabs-chosen-text"
    >
      {@render inside(true)}
    </Pill>
  {:else if isChosen}
    <span
      data-part="mark"
      class="pm-tabs-mark mark"
      aria-hidden="true"
      style:left={at ? `${at.left}px` : undefined}
      style:width={at ? `${at.width}px` : undefined}
    ></span>
  {/if}
</button>

<style>
  @layer pickman {
    .tab {
      display: flex;
      max-width: 100%;
      flex: none;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding-block: 0;
      border: 0;
      background: none;
      white-space: nowrap;
      transition: color var(--pm-tabs-fade);
      --pm-press-area: var(--pm-tabs-press-area);
    }

    /* Its focus line lies over the pill of its neighbour. */
    .tab[data-state-focus]:not(.passed) {
      z-index: 3;
    }

    /* The pill lies between the text of a tab and the copy of it, so for that long the tab is no layer of
       its own. Both are dimmed then, and not the tab. */
    .tab.passed {
      opacity: 1;
    }

    .own.dimmed {
      opacity: var(--pm-opacity-disabled);
    }

    .own {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: inherit;
    }

    .mark {
      position: absolute;
      left: 0;
      bottom: 0;
      width: 100%;
      pointer-events: none;
    }
  }
</style>
