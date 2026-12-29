<script lang="ts">
  // One item of a Toggle Group.
  import type { Gliding } from "../shared/glide.svelte"
  import Pill from "../shared/pill.svelte"
  import { pressable } from "../shared/press.svelte"
  import Icon from "../theme/icon.svelte"
  import { toggleGroupMotion, type ToggleGroupItem } from "./look"

  type Props = {
    item: ToggleGroupItem
    isChosen: boolean
    /** One choice of several, and not one alone. */
    isOneOfMany: boolean
    /** The whole group is disabled. */
    isOff: boolean
    /** Whether Tab goes to it. */
    isInOrder: boolean
    glide: Gliding
    onChoose: () => void
    onFocus: () => void
    onKey: (event: KeyboardEvent) => void
  }

  let { item, isChosen, isOneOfMany, isOff, isInOrder, glide, onChoose, onFocus, onKey }: Props = $props()

  const isItemOff = $derived(isOff || item.disabled === true)
  /** It is dimmed itself, and not with the whole group. */
  const isDimmed = $derived(item.disabled === true && !isOff)
  const isPassed = $derived(!isOneOfMany && glide.glides)

  const value = $derived(item.value)

  const press = pressable({
    get disabled() {
      return isItemOff
    },
    onPress: () => onChoose(),
  })
</script>

{#snippet inside()}
  {#if item.icon !== undefined}
    <span class="pm-toggle-group-icon icon">
      {#if typeof item.icon === "string"}
        <Icon name={item.icon} width="100%" height="100%" />
      {:else}
        {@render item.icon()}
      {/if}
    </span>
  {/if}
  {#if !item.labelHidden}<span>{item.label}</span>{/if}
{/snippet}

<button
  data-part="item/{item.value}"
  data-entry="item"
  {...press.control}
  type="button"
  role={isOneOfMany ? undefined : "radio"}
  disabled={isItemOff}
  tabindex={isInOrder ? 0 : -1}
  class={["pm-toggle-group-item item", { passed: isPassed }]}
  data-label-hidden={item.labelHidden || undefined}
  data-choice-selected={isChosen || undefined}
  data-state-disabled={isDimmed || undefined}
  aria-checked={isOneOfMany ? undefined : isChosen}
  aria-pressed={isOneOfMany ? isChosen : undefined}
  aria-label={item.labelHidden ? item.label : undefined}
  onfocus={onFocus}
  onkeydown={onKey}
  {@attach (element) => glide.entry(value, element)}
>
  <span class={["own", { dimmed: isDimmed && isPassed }]}>{@render inside()}</span>
  <Pill
    value={item.value}
    {isChosen}
    glide={isOneOfMany ? undefined : glide}
    fades={isOneOfMany ? toggleGroupMotion.pillOpacity.transition : undefined}
    {isDimmed}
    pillClass="pm-toggle-group-pill"
    textClass="pm-toggle-group-chosen-text"
  >
    {@render inside()}
  </Pill>
</button>

<style>
  @layer pickman {
    .item {
      display: flex;
      flex: none;
      align-items: center;
      justify-content: center;
      margin: 0;
      padding-block: 0;
      border: 0;
      background: none;
      white-space: nowrap;
      transition: color var(--pm-toggle-group-fade);
      --pm-press-area: var(--pm-toggle-group-press-area);
    }

    /* A press on it is one on the row, which takes no focus. */
    .item:disabled {
      pointer-events: none;
    }

    /* Its focus line lies over the pill of its neighbour. */
    .item[data-state-focus]:not(.passed) {
      z-index: 3;
    }

    /* The pill lies between the text of an item and the copy of it, so for that long the item is no layer
       of its own. Both are dimmed then, and not the item. */
    .item.passed {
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
  }
</style>
