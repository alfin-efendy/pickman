<script lang="ts">
  // One item of a Toggle Group.
  import type { Gliding } from "../shared/glide.svelte"
  import IconAndLabel from "../shared/icon-and-label.svelte"
  import Pill from "../shared/pill.svelte"
  import { pressable } from "../shared/press.svelte"
  import type { TabStop } from "../shared/tab-stop.svelte"
  import { toggleGroupMotion, type ToggleGroupItem } from "./look"

  type Props = {
    item: ToggleGroupItem
    isChosen: boolean
    /** One choice of several, and not one alone. */
    isOneOfMany: boolean
    /** The whole group is disabled. */
    isOff: boolean
    stop: TabStop
    glide: Gliding
    onChoose: () => void
    onKey: (event: KeyboardEvent) => void
  }

  let { item, isChosen, isOneOfMany, isOff, stop, glide, onChoose, onKey }: Props = $props()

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

{#snippet inside(isCopy: boolean)}
  <IconAndLabel
    icon={item.icon}
    iconClass="pm-toggle-group-icon"
    label={item.labelHidden ? undefined : item.label}
    {isCopy}
  />
{/snippet}

<button
  data-part="item/{item.value}"
  data-entry="item"
  {...press.control}
  type="button"
  role={isOneOfMany ? undefined : "radio"}
  disabled={isItemOff}
  tabindex={stop.value === value ? 0 : -1}
  class={["pm-toggle-group-item item", { passed: isPassed }]}
  data-label-hidden={item.labelHidden || undefined}
  data-choice-selected={isChosen || undefined}
  data-state-disabled={isDimmed || undefined}
  aria-checked={isOneOfMany ? undefined : isChosen}
  aria-pressed={isOneOfMany ? isChosen : undefined}
  aria-label={item.labelHidden ? item.label : undefined}
  onfocus={() => stop.enter(value)}
  onblur={stop.leave}
  onkeydown={onKey}
  {@attach (element) => glide.entry(value, element)}
>
  <span class={["own", { dimmed: isDimmed && isPassed }]}>{@render inside(false)}</span>
  <Pill
    value={item.value}
    {isChosen}
    glide={isOneOfMany ? undefined : glide}
    fades={isOneOfMany ? toggleGroupMotion.pillOpacity.transition : undefined}
    {isDimmed}
    pillClass="pm-toggle-group-pill"
    textClass="pm-toggle-group-chosen-text"
  >
    {@render inside(true)}
  </Pill>
</button>

<style>
  @layer pickman {
    .item {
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
      transition: color var(--pm-toggle-group-fade);
      --pm-press-area: var(--pm-toggle-group-press-area);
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
      min-width: 0;
      align-items: center;
      gap: inherit;
    }
  }
</style>
