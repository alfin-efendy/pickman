<script lang="ts">
  // One tab in the list.
  import type { Gliding } from "../shared/glide.svelte"
  import Pill from "../shared/pill.svelte"
  import { pressable } from "../shared/press.svelte"
  import Icon from "../theme/icon.svelte"
  import type { TabsItem, TabsVariant } from "./look"

  type Props = {
    id: string
    /** The id of its panel, while that is there. */
    panel: string | undefined
    item: TabsItem
    variant: TabsVariant
    isChosen: boolean
    /** Whether Tab goes to it. */
    isInOrder: boolean
    glide: Gliding
    onChoose: () => void
    onKey: (event: KeyboardEvent) => void
  }

  let { id, panel, item, variant, isChosen, isInOrder, glide, onChoose, onKey }: Props = $props()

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

{#snippet inside()}
  {#if item.icon !== undefined}
    <span class="pm-tabs-icon icon">
      {#if typeof item.icon === "string"}
        <Icon name={item.icon} width="100%" height="100%" />
      {:else}
        {@render item.icon()}
      {/if}
    </span>
  {/if}
  <span>{item.label}</span>
{/snippet}

<button
  {id}
  data-part="tab/{item.value}"
  data-entry="item"
  {...press.control}
  type="button"
  role="tab"
  disabled={isDimmed}
  tabindex={isInOrder ? 0 : -1}
  class={["pm-tabs-tab tab", { passed: isPassed }]}
  data-choice-selected={isChosen || undefined}
  data-state-disabled={isDimmed || undefined}
  aria-selected={isChosen}
  aria-controls={panel}
  onkeydown={onKey}
  {@attach (element) => glide.entry(value, element)}
>
  <span class={["own", { dimmed: isDimmed && isPassed }]}>{@render inside()}</span>
  {#if variant === "pill"}
    <Pill
      value={item.value}
      {isChosen}
      {glide}
      {isDimmed}
      pillClass="pm-tabs-pill"
      textClass="pm-tabs-chosen-text"
    >
      {@render inside()}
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

    /* A press on it is one on the row, which takes no focus. */
    .tab:disabled {
      pointer-events: none;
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
      align-items: center;
      gap: inherit;
    }

    .icon {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }

    .icon > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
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
