<script lang="ts">
  import "./look.css"

  import { createAttachmentKey } from "svelte/attachments"
  import { on } from "svelte/events"
  import { untrack } from "svelte"
  import type { Attachment } from "svelte/attachments"

  import { nextInGroup } from "../behavior/group"
  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import type { Props, Rest } from "../shared/rest"
  import { moving } from "../theme/moving"
  import { report } from "../theme/report"
  import { radioGroupDefaults, radioGroupMotion, type RadioGroupOptions } from "./look"

  let {
    label,
    items,
    value = $bindable(radioGroupDefaults.value),
    onValueChange,
    invalid = radioGroupDefaults.invalid,
    disabled = radioGroupDefaults.disabled,
    name,
    ...rest
  }: Props<RadioGroupOptions> = $props()

  const { dotX, dotY, dotScale } = radioGroupMotion

  const field = fieldScope()
  const isOff = $derived(disabled || field.disabled === true)

  // --- Focus management ---
  /** The value that last had the focus, to come back to it with Tab. */
  let lastFocused = $state<string | undefined>(undefined)

  /** Which item gets tabindex 0: the last focused, the chosen, or the first enabled. */
  const tabbable = $derived.by(() => {
    if (isOff) return undefined
    if (lastFocused !== undefined && items.some((it) => it.value === lastFocused && !it.disabled && !isOff))
      return lastFocused
    if (value !== null) {
      const chosen = items.find((it) => it.value === value && !it.disabled)
      if (chosen) return chosen.value
    }
    const first = items.find((it) => !it.disabled)
    return first?.value
  })

  function choose(itemValue: string): void {
    if (value === itemValue) return
    value = itemValue
    onValueChange?.(itemValue)
  }

  function onKeydown(event: KeyboardEvent): void {
    if (isOff) return
    const target = event.target as HTMLElement
    const itemValue = target.dataset.value
    if (itemValue === undefined) return

    const index = items.findIndex((it) => it.value === itemValue)
    if (index === -1) return

    // Space chooses the item. Enter does nothing in a radio group.
    if (event.key === "Enter") {
      event.preventDefault()
      return
    }
    if (event.key === " ") {
      event.preventDefault()
      if (items[index]!.disabled) return
      choose(itemValue)
      return
    }

    const next = nextInGroup(items, index, event.key, { direction: "both", loop: true })
    if (next === undefined) return
    event.preventDefault()
    const nextItem = items[next]!
    // Focus and choose.
    const list = target.closest("[role='radiogroup']")
    if (!list) return
    const nextEl = list.querySelector(`[data-value="${CSS.escape(nextItem.value)}"]`) as HTMLElement | null
    nextEl?.focus()
    lastFocused = nextItem.value
    if (!nextItem.disabled) choose(nextItem.value)
  }

  // --- Dot tracking ---
  let listEl = $state<HTMLElement>()
  const ringEls = new Map<string, HTMLElement>()

  function trackRing(itemValue: string) {
    const key = createAttachmentKey()
    return {
      [key]: (el: HTMLElement) => {
        ringEls.set(itemValue, el)
        return () => ringEls.delete(itemValue)
      },
    }
  }

  /** Where the dot is: the centre of the chosen ring relative to the list. */
  function dotPositionOf(itemValue: string): { x: number; y: number } | undefined {
    const list = listEl
    const el = ringEls.get(itemValue)
    if (!list || !el) return undefined
    const listRect = list.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    return {
      x: elRect.left + elRect.width / 2 - listRect.left,
      y: elRect.top + elRect.height / 2 - listRect.top,
    }
  }

  // Dot glide animation.
  const dotXMoving = moving(0, "place")
  const dotYMoving = moving(0, "place")
  const dotScaleMoving = moving(0, "place")

  let dotPlaced = $state(false)

  $effect(() => {
    if (value === null) {
      dotScaleMoving.jump(0)
      dotPlaced = false
      return
    }
    const pos = dotPositionOf(value)
    if (!pos) {
      dotScaleMoving.jump(0)
      dotPlaced = false
      return
    }
    if (!dotPlaced) {
      // First appearance: jump to position, scale in.
      dotXMoving.jump(pos.x)
      dotYMoving.jump(pos.y)
      dotScaleMoving.to(1, dotScale.transition)
      dotPlaced = true
    } else {
      // Glide to new position.
      dotXMoving.to(pos.x, dotX.transition)
      dotYMoving.to(pos.y, dotY.transition)
      dotScaleMoving.to(1, dotScale.transition)
    }
  })

  // When the window resizes, the dot should jump to its new position (no glide).
  $effect(() => {
    if (!listEl) return
    const observer = new ResizeObserver(() => {
      if (value === null || !dotPlaced) return
      const pos = dotPositionOf(value)
      if (!pos) return
      dotXMoving.jump(pos.x)
      dotYMoving.jump(pos.y)
    })
    observer.observe(listEl)
    return () => observer.disconnect()
  })

  const showDot = $derived(value !== null && dotScaleMoving.value > 0)

  $effect(() => {
    if (!label && !field.label)
      report("RadioGroup", "it has no label. Give it a label or place it in a Field.")
  })

  /** A reset of the form brings this back. */
  const startValue = untrack(() => value)
  const resets: Attachment<HTMLElement> = (element) => {
    return on(element.ownerDocument, "reset", (event) => {
      const form = element.closest("form")
      if (event.target === form && !event.defaultPrevented) value = startValue
    })
  }

  /** Which ring the keyboard focus is on. */
  let focusedRing = $state<string | undefined>(undefined)
  /** Whether the focus came from a key. */
  let focusIsLined = $state(false)
</script>

<div
  {...rest satisfies Rest<RadioGroupOptions>}
  {...describedBy(field, rest)}
  class={["pm-radio-group", rest.class]}
  role="radiogroup"
  aria-label={label ?? field.label}
  aria-invalid={invalid || rest["aria-invalid"] || undefined}
  aria-disabled={isOff || undefined}
  data-state-disabled={isOff || undefined}
  data-state-error={invalid || undefined}
  style:--pm-radio-group-fade={fade()}
  onkeydown={onKeydown}
  {@attach resets}
>
  <div bind:this={listEl} class="pm-radio-group-list list" data-part="list">
    <!-- The floating dot -->
    {#if showDot}
      <span
        data-part="dot"
        class="pm-radio-group-dot dot"
        aria-hidden="true"
        style:left="{dotXMoving.value}px"
        style:top="{dotYMoving.value}px"
        style:scale={dotScaleMoving.value}
      ></span>
    {/if}
    {#each items as item (item.value)}
      {@const isChosen = value === item.value}
      {@const isFocused = focusedRing === item.value && focusIsLined}
      {@const isItemOff = item.disabled || isOff}
      <div
        class="row"
        data-entry="item"
        data-choice-selected={isChosen || undefined}
        data-state-focus={isFocused || undefined}
        data-state-error={invalid || undefined}
        data-state-disabled={(item.disabled && !isOff) || undefined}
      >
        <button
          {...trackRing(item.value)}
          data-part="ring/{item.value}"
          data-value={item.value}
          data-pressable=""
          type="button"
          role="radio"
          class="pm-radio-group-ring ring"
          aria-checked={isChosen}
          aria-label={item.label}
          aria-disabled={isItemOff || undefined}
          disabled={isItemOff}
          tabindex={item.value === tabbable ? 0 : -1}
          onclick={(e: MouseEvent) => {
            e.preventDefault()
            if (isItemOff) return
            lastFocused = item.value
            choose(item.value)
          }}
          onfocus={() => {
            lastFocused = item.value
            focusedRing = item.value
            const target = ringEls.get(item.value)
            if (target) focusIsLined = target.matches(":focus-visible")
          }}
          onblur={() => {
            if (focusedRing === item.value) {
              focusedRing = undefined
              focusIsLined = false
            }
          }}
          onpointerdown={() => {
            focusIsLined = false
          }}
        >
        </button>
        <span
          class="texts"
          onclick={() => {
            if (isItemOff) return
            const el = ringEls.get(item.value)
            el?.focus()
            el?.click()
          }}
        >
          <span class="pm-radio-group-label">{item.label}</span>
          {#if item.description}
            <span class="pm-radio-group-description">{item.description}</span>
          {/if}
        </span>
      </div>
    {/each}
  </div>
  {#if name !== undefined && value !== null}
    <input type="hidden" {name} {value} disabled={isOff} />
  {/if}
</div>

<style>
  @layer pickman {
    .pm-radio-group {
      display: inline-flex;
      flex-direction: column;
      flex: none;
      width: fit-content;
      max-width: 100%;
      --pm-press-area: var(--pm-radio-group-press-area);
    }

    .list {
      display: flex;
      flex-direction: column;
      position: relative;
    }

    .dot {
      position: absolute;
      width: 8px;
      height: 8px;
      border-radius: var(--pm-radius-full);
      transform: translate(-50%, -50%);
      pointer-events: none;
      z-index: 1;
    }

    .row {
      display: flex;
      align-items: flex-start;
      cursor: pointer;
    }

    .row[data-state-disabled] {
      cursor: default;
    }

    .ring {
      flex: none;
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
      border-radius: var(--pm-radius-full);
      border: 0;
      padding: 0;
      margin: 0;
      background: transparent;
      /* Centre on the first line of text. */
      margin-top: calc((var(--pm-text-label-line) - 20px) / 2);
      cursor: pointer;
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      position: relative;
    }

    .ring:disabled {
      cursor: default;
    }

    .ring:not([data-listens]):focus-visible {
      outline-style: solid;
      outline-color: var(--pm-color-ring);
    }

    /* The press area reaches out of a small ring. */
    .ring::after {
      content: "";
      position: absolute;
      inset: min(0px, (100% - var(--pm-press-area)) / 2);
      border-radius: inherit;
    }

    .texts {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 2px;
      margin-inline-start: var(--pm-space-s12);
      cursor: pointer;
    }

    .row[data-state-disabled] .texts {
      cursor: default;
    }

    .pm-radio-group-label {
      display: block;
    }

    .pm-radio-group-description {
      display: block;
    }
  }
</style>
