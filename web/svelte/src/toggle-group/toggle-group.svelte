<script lang="ts">
  import "./look.css"

  import { createAttachmentKey } from "svelte/attachments"

  import { nextInGroup } from "../behavior/group"
  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import type { Props, Rest } from "../shared/rest"
  import Icon from "../theme/icon.svelte"
  import { moving } from "../theme/moving"
  import { toggleGroupDefaults, toggleGroupMotion, type ToggleGroupOptions } from "./look"

  let {
    label,
    items,
    multiple = false,
    value = $bindable(multiple ? [] : null),
    onValueChange,
    stretch = toggleGroupDefaults.stretch,
    disabled = toggleGroupDefaults.disabled,
    ...rest
  }: Props<ToggleGroupOptions> = $props()

  const { pillX, pillOpacity, itemColor } = toggleGroupMotion

  const field = fieldScope()
  const isOff = $derived(disabled || field.disabled === true)

  // --- Focus management ---
  /** The value that last had the focus, to come back to it with Tab. */
  let lastFocused = $state<string | undefined>(undefined)

  /** Which item gets tabindex 0: the last focused, or the first chosen, or the first enabled. */
  const tabbable = $derived.by(() => {
    if (isOff) return undefined
    // The one that last had the focus.
    if (lastFocused !== undefined && items.some((it) => it.value === lastFocused && !it.disabled && !isOff))
      return lastFocused
    // The first chosen one.
    if (!multiple && value !== null) {
      const chosen = items.find((it) => it.value === value && !it.disabled)
      if (chosen) return chosen.value
    }
    if (multiple && Array.isArray(value) && value.length > 0) {
      const first = items.find((it) => (value as string[]).includes(it.value) && !it.disabled)
      if (first) return first.value
    }
    // The first enabled one.
    const first = items.find((it) => !it.disabled)
    return first?.value
  })

  /** Is this value currently selected? */
  function isSelected(itemValue: string): boolean {
    if (multiple) return Array.isArray(value) && value.includes(itemValue)
    return value === itemValue
  }

  function choose(itemValue: string): void {
    if (multiple) {
      const list = Array.isArray(value) ? value : []
      const next = list.includes(itemValue)
        ? list.filter((v) => v !== itemValue)
        : items.filter((it) => list.includes(it.value) || it.value === itemValue).map((it) => it.value)
      value = next
      ;(onValueChange as ((v: string[]) => void) | undefined)?.(next)
    } else {
      if (value === itemValue) return
      value = itemValue
      ;(onValueChange as ((v: string) => void) | undefined)?.(itemValue)
    }
  }

  function onKeydown(event: KeyboardEvent): void {
    if (isOff) return
    const target = event.target as HTMLElement
    const itemValue = target.dataset.value
    if (itemValue === undefined) return

    const index = items.findIndex((it) => it.value === itemValue)
    if (index === -1) return

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault()
      if (items[index]!.disabled) return
      choose(itemValue)
      return
    }

    const next = nextInGroup(items, index, event.key, { direction: "row", loop: true })
    if (next === undefined) return
    event.preventDefault()
    const nextItem = items[next]!
    // Focus the next item.
    const list = target.closest("[role]")
    if (!list) return
    const nextEl = list.querySelector(`[data-value="${CSS.escape(nextItem.value)}"]`) as HTMLElement | null
    nextEl?.focus()
    lastFocused = nextItem.value
    // In single-choice mode, arrow keys also choose.
    if (!multiple && !nextItem.disabled) choose(nextItem.value)
  }

  // --- Pill tracking ---
  let listEl = $state<HTMLElement>()
  const itemEls = new Map<string, HTMLElement>()

  function trackItem(itemValue: string) {
    const key = createAttachmentKey()
    return {
      [key]: (el: HTMLElement) => {
        itemEls.set(itemValue, el)
        return () => itemEls.delete(itemValue)
      },
    }
  }

  /** Where the pill is in a single-choice group: the offset and size of the chosen item. */
  function pillRectOf(itemValue: string): { left: number; width: number } | undefined {
    const list = listEl
    const el = itemEls.get(itemValue)
    if (!list || !el) return undefined
    const listRect = list.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    return { left: elRect.left - listRect.left, width: elRect.width }
  }

  // Single-choice pill animation.
  const pillXMoving = moving(0, "place")
  const pillWidthMoving = moving(0, "place")
  const pillOpacityMoving = moving(0, "look")

  /** Whether the pill has ever been placed. Used to fade in instead of glide on first appearance. */
  let pillPlaced = $state(false)

  $effect(() => {
    if (multiple || value === null) {
      pillOpacityMoving.to(0, pillOpacity.transition)
      pillPlaced = false
      return
    }
    const rect = pillRectOf(value as string)
    if (!rect) {
      pillOpacityMoving.to(0, pillOpacity.transition)
      pillPlaced = false
      return
    }
    if (!pillPlaced) {
      // First appearance: jump to position, fade in.
      pillXMoving.jump(rect.left)
      pillWidthMoving.jump(rect.width)
      pillOpacityMoving.to(1, pillOpacity.transition)
      pillPlaced = true
    } else {
      // Glide to new position.
      pillXMoving.to(rect.left, pillX.transition)
      pillWidthMoving.to(rect.width, pillX.transition)
      pillOpacityMoving.to(1, pillOpacity.transition)
    }
  })

  // When the window resizes, the pill should jump to its new position (no glide).
  $effect(() => {
    if (!listEl) return
    const observer = new ResizeObserver(() => {
      if (multiple || value === null || !pillPlaced) return
      const rect = pillRectOf(value as string)
      if (!rect) return
      pillXMoving.jump(rect.left)
      pillWidthMoving.jump(rect.width)
    })
    observer.observe(listEl)
    return () => observer.disconnect()
  })

  const showSinglePill = $derived(!multiple && value !== null && pillOpacityMoving.value > 0)
</script>

<div
  {...rest satisfies Rest<ToggleGroupOptions>}
  {...describedBy({ description: field.description, error: field.error }, rest)}
  class={["pm-toggle-group", rest.class]}
  role={multiple ? "group" : "radiogroup"}
  aria-label={label ?? field.label}
  aria-disabled={isOff || undefined}
  data-state-disabled={isOff || undefined}
  data-stretch={stretch || undefined}
  style:--pm-toggle-group-fade={fade(itemColor.transition)}
  onkeydown={onKeydown}
>
  <div bind:this={listEl} class="pm-toggle-group-list list">
    <!-- Single-choice pill -->
    {#if showSinglePill}
      <span
        data-part="pill"
        class="pm-toggle-group-pill pill"
        aria-hidden="true"
        style:left="{pillXMoving.value}px"
        style:width="{pillWidthMoving.value}px"
        style:opacity={pillOpacityMoving.value}
      ></span>
    {/if}
    {#each items as item (item.value)}
      <button
        {...trackItem(item.value)}
        data-part="item/{item.value}"
        data-entry="item"
        data-value={item.value}
        data-label-hidden={item.labelHidden || undefined}
        data-choice-selected={isSelected(item.value) || undefined}
        data-state-disabled={(item.disabled && !isOff) || undefined}
        class={["pm-toggle-group-item item", stretch && "stretch"]}
        type="button"
        role={multiple ? "button" : "radio"}
        aria-checked={multiple ? undefined : isSelected(item.value)}
        aria-pressed={multiple ? isSelected(item.value) : undefined}
        aria-label={item.labelHidden ? item.label : undefined}
        aria-disabled={item.disabled || isOff || undefined}
        tabindex={item.value === tabbable ? 0 : -1}
        onclick={(e: MouseEvent) => {
          e.preventDefault()
          if (item.disabled || isOff) return
          lastFocused = item.value
          choose(item.value)
        }}
        onfocus={() => {
          lastFocused = item.value
        }}
      >
        {#if multiple && isSelected(item.value)}
          <span class="pm-toggle-group-pill item-pill" aria-hidden="true"></span>
        {/if}
        {#if item.icon !== undefined}
          <span class="pm-toggle-group-icon icon-part">
            {#if typeof item.icon === "string"}
              <Icon name={item.icon} width="100%" height="100%" />
            {:else}
              {@render item.icon()}
            {/if}
          </span>
        {/if}
        {#if !item.labelHidden}
          <span class="label-text">{item.label}</span>
        {/if}
      </button>
    {/each}
  </div>
</div>

<style>
  @layer pickman {
    .pm-toggle-group {
      display: inline-flex;
      flex: none;
      width: fit-content;
      max-width: 100%;
      --pm-press-area: var(--pm-toggle-group-press-area);
    }

    .pm-toggle-group[data-stretch] {
      width: 100%;
    }

    .list {
      display: flex;
      position: relative;
      align-items: center;
      width: 100%;
      overflow: hidden;
    }

    .pill {
      position: absolute;
      top: var(--pm-space-s2);
      bottom: var(--pm-space-s2);
      pointer-events: none;
    }

    .item {
      display: inline-flex;
      flex: none;
      position: relative;
      align-items: center;
      justify-content: center;
      border: 0;
      margin: 0;
      padding-block: 0;
      cursor: pointer;
      background: transparent;
      transition: color var(--pm-toggle-group-fade);
      outline-style: none;
      outline-width: 2px;
      outline-offset: 2px;
      z-index: 1;
    }

    .item:focus-visible {
      outline-style: solid;
      outline-color: var(--pm-color-ring);
    }

    .item[data-state-disabled] {
      cursor: default;
    }

    .item.stretch {
      flex: 1 1 0%;
    }

    .item-pill {
      position: absolute;
      inset: 0;
      z-index: -1;
      pointer-events: none;
    }

    .icon-part {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }

    .icon-part > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    .label-text {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
</style>
