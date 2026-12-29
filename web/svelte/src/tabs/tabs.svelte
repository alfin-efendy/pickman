<script lang="ts">
  import "./look.css"

  import { createAttachmentKey } from "svelte/attachments"
  import { untrack } from "svelte"

  import { nextInGroup } from "../behavior/group"
  import { fade } from "../shared/fade"
  import type { Props, Rest } from "../shared/rest"
  import Icon from "../theme/icon.svelte"
  import { moving } from "../theme/moving"
  import { tabsDefaults, tabsMotion, type TabsOptions } from "./look"

  let {
    label,
    items,
    value = $bindable(),
    onValueChange,
    variant = tabsDefaults.variant,
    stretch = tabsDefaults.stretch,
    ...rest
  }: Props<TabsOptions> = $props()

  const { markX, tabColor, panelOpacity, panelY } = tabsMotion

  // --- Effective value: defaults to first item ---
  const effective = $derived(value ?? items[0]?.value ?? null)

  // --- Ids for ARIA linking between tabs and panels ---
  const baseId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? `pm-tabs-${crypto.randomUUID().slice(0, 8)}`
      : `pm-tabs-${Math.random().toString(36).slice(2, 10)}`
  const tabIdOf = (v: string) => `${baseId}-tab-${v}`
  const panelIdOf = (v: string) => `${baseId}-panel-${v}`

  // --- Focus management ---
  /** Which tab gets tabindex 0: the chosen one, else the first enabled one. */
  const tabbable = $derived.by(() => {
    // The chosen one, if it is enabled.
    if (effective !== null) {
      const chosen = items.find((it) => it.value === effective && !it.disabled)
      if (chosen) return chosen.value
    }
    // The first enabled one.
    const first = items.find((it) => !it.disabled)
    return first?.value ?? null
  })

  function choose(itemValue: string): void {
    if (effective === itemValue) return
    value = itemValue
    onValueChange?.(itemValue)
  }

  function onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement
    const itemValue = target.dataset.value
    if (itemValue === undefined) return

    const index = items.findIndex((it) => it.value === itemValue)
    if (index === -1) return

    const next = nextInGroup(items, index, event.key, { direction: "row", loop: true })
    if (next !== undefined) {
      event.preventDefault()
      const nextItem = items[next]!
      // Focus the next tab.
      const list = target.closest("[role='tablist']")
      if (!list) return
      const nextEl = list.querySelector(`[data-value="${CSS.escape(nextItem.value)}"]`) as HTMLElement | null
      nextEl?.focus()
      // Moving also chooses.
      if (!nextItem.disabled) choose(nextItem.value)
      return
    }
  }

  // --- Mark tracking ---
  let listEl = $state<HTMLElement>()
  const tabEls = new Map<string, HTMLElement>()

  function trackTab(itemValue: string) {
    const key = createAttachmentKey()
    return {
      [key]: (el: HTMLElement) => {
        tabEls.set(itemValue, el)
        return () => tabEls.delete(itemValue)
      },
    }
  }

  /** Where the mark is: the offset and size of the chosen tab within the list. */
  function markRectOf(itemValue: string): { left: number; width: number } | undefined {
    const list = listEl
    const el = tabEls.get(itemValue)
    if (!list || !el) return undefined
    const listRect = list.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    return { left: elRect.left - listRect.left + list.scrollLeft, width: elRect.width }
  }

  // Mark animation.
  const markXMoving = moving(0, "place")
  const markWidthMoving = moving(0, "place")

  /** Whether the mark has ever been placed. Used to jump instead of glide on first appearance. */
  let markPlaced = $state(false)

  $effect(() => {
    if (effective === null) {
      markPlaced = false
      return
    }
    const rect = markRectOf(effective)
    if (!rect) {
      markPlaced = false
      return
    }
    if (!markPlaced) {
      // First appearance: jump to position.
      markXMoving.jump(rect.left)
      markWidthMoving.jump(rect.width)
      markPlaced = true
    } else {
      // Glide to new position.
      markXMoving.to(rect.left, markX.transition)
      markWidthMoving.to(rect.width, markX.transition)
    }
  })

  // When the window resizes, the mark should jump to its new position (no glide).
  $effect(() => {
    if (!listEl) return
    const observer = new ResizeObserver(() => {
      if (effective === null || !markPlaced) return
      const rect = markRectOf(effective)
      if (!rect) return
      markXMoving.jump(rect.left)
      markWidthMoving.jump(rect.width)
    })
    observer.observe(listEl)
    return () => observer.disconnect()
  })

  const showMark = $derived(effective !== null && markPlaced)

  // --- Panel transition ---
  // When the chosen tab changes, the new panel enters with opacity and from 4 below.
  const panelOpacityMoving = moving(1, "look")
  const panelYMoving = moving(0, "place")

  /** Track the previous value to detect changes. */
  // svelte-ignore state_referenced_locally
  let tracked = effective

  $effect(() => {
    const current = effective
    const previous = untrack(() => tracked)
    if (current === previous) return
    tracked = current
    // Start the enter animation for the new panel.
    panelOpacityMoving.jump(panelOpacity.from)
    panelOpacityMoving.to(panelOpacity.to, panelOpacity.transition)
    panelYMoving.jump(panelY.from)
    panelYMoving.to(panelY.to, panelY.transition)
  })

  // --- Scroll the chosen tab into view ---
  function scrollTabIntoView(itemValue: string): void {
    const el = tabEls.get(itemValue)
    if (!el) return
    el.scrollIntoView({ block: "nearest", inline: "nearest" })
  }

  $effect(() => {
    if (effective !== null) scrollTabIntoView(effective)
  })

  // --- Panel focus management ---
  let panelEl = $state<HTMLElement>()
  let panelFocusVisible = $state(false)
  /** Whether the panel itself is in Tab order because nothing inside it can take the focus. */
  let panelTabbable = $state(false)

  const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

  /** Updates whether the panel needs to be in the Tab order. */
  function checkPanelFocus(): void {
    if (!panelEl) {
      panelTabbable = false
      return
    }
    panelTabbable = panelEl.querySelector(FOCUSABLE) === null
  }

  // After the panel mounts or its content changes, check whether it has focusable content.
  $effect(() => {
    void effective
    void panelEl
    checkPanelFocus()
  })

  function onListKeydown(event: KeyboardEvent): void {
    if (event.key === "Tab" && !event.shiftKey) {
      if (panelTabbable && panelEl) {
        event.preventDefault()
        panelEl.focus()
      }
    }
  }

  function onPanelFocus(event: FocusEvent): void {
    if (event.target !== panelEl) return
    // The panel shows the focus line when it gets the focus from the keyboard.
    panelFocusVisible = panelEl!.matches(":focus-visible")
  }

  function onPanelBlur(event: FocusEvent): void {
    if (event.target !== panelEl) return
    panelFocusVisible = false
  }
</script>

<div
  {...rest satisfies Rest<TabsOptions>}
  class={["pm-tabs", rest.class]}
  data-variant={variant}
  data-stretch={stretch || undefined}
  style:--pm-tabs-fade={fade(tabColor.transition)}
>
  <!-- The list of tabs. -->
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div
    bind:this={listEl}
    class="pm-tabs-list list"
    data-part="list"
    data-variant={variant}
    role="tablist"
    aria-label={label}
    onkeydown={(e) => {
      onKeydown(e)
      onListKeydown(e)
    }}
  >
    <!-- The mark behind the chosen tab. -->
    {#if showMark}
      <span
        data-part="mark"
        data-variant={variant}
        class={["pm-tabs-mark mark", variant === "line" && "mark-line"]}
        aria-hidden="true"
        style:left="{markXMoving.value}px"
        style:width="{markWidthMoving.value}px"
      ></span>
    {/if}
    {#each items as item (item.value)}
      <button
        {...trackTab(item.value)}
        data-part="tab/{item.value}"
        data-entry="item"
        data-value={item.value}
        data-variant={variant}
        data-choice-selected={effective === item.value || undefined}
        data-state-disabled={item.disabled || undefined}
        class={["pm-tabs-tab tab", stretch && "stretch"]}
        type="button"
        role="tab"
        id={tabIdOf(item.value)}
        aria-selected={effective === item.value}
        aria-disabled={item.disabled || undefined}
        aria-controls={panelIdOf(item.value)}
        tabindex={item.value === tabbable ? 0 : -1}
        onclick={(e: MouseEvent) => {
          e.preventDefault()
          if (item.disabled) return
          choose(item.value)
        }}
      >
        {#if item.icon !== undefined}
          <span class="pm-tabs-icon icon-part">
            {#if typeof item.icon === "string"}
              <Icon name={item.icon} width="100%" height="100%" />
            {:else}
              {@render item.icon()}
            {/if}
          </span>
        {/if}
        <span class="label-text">{item.label}</span>
      </button>
    {/each}
  </div>
  <!-- The panel of the chosen tab. Only the chosen one is drawn. -->
  {#each items as item (item.value)}
    {#if effective === item.value}
      <div
        bind:this={panelEl}
        data-part="panel/{item.value}"
        class="pm-tabs-panel panel"
        data-state-focus={panelFocusVisible || undefined}
        role="tabpanel"
        id={panelIdOf(item.value)}
        aria-labelledby={tabIdOf(item.value)}
        tabindex={panelTabbable ? 0 : undefined}
        onfocus={onPanelFocus}
        onblur={onPanelBlur}
        style:opacity={panelOpacityMoving.value}
        style:transform={panelYMoving.value !== 0 ? `translateY(${panelYMoving.value}px)` : undefined}
      >
        {#if item.content}
          {@render item.content()}
        {/if}
      </div>
    {/if}
  {/each}
</div>

<style>
  @layer pickman {
    .pm-tabs {
      display: flex;
      flex-direction: column;
      width: 100%;
    }

    .list {
      display: flex;
      position: relative;
      align-items: center;
      overflow-x: auto;
      overflow-y: hidden;
      /* Hide scrollbar but keep scroll. */
      scrollbar-width: none;
    }
    .list::-webkit-scrollbar {
      display: none;
    }
    /* The line variant has a border along the lower edge only. The generated look.css wraps all edges
       with an inset box-shadow, so the component puts it at the bottom. */
    .list[data-variant="line"] {
      box-shadow: inset 0 calc(-1 * var(--pm-tabs-list-line-width)) 0 0 var(--pm-tabs-list-line);
    }

    .mark {
      position: absolute;
      pointer-events: none;
    }
    .mark:not(.mark-line) {
      top: var(--pm-space-s4);
      bottom: var(--pm-space-s4);
    }
    .mark-line {
      bottom: 0;
    }

    .tab {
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
      transition: color var(--pm-tabs-fade);
      outline-style: none;
      outline-width: 2px;
      outline-offset: 2px;
      z-index: 1;
    }

    /* Before the scripts run, the mark is not placed. The chosen tab shows its own fill then, so that
       a server-rendered page can be read. Once the mark appears it sits on top. */
    .tab[data-choice-selected][data-variant="pill"] {
      background-color: var(--pm-color-primary-fill);
    }

    .tab:focus-visible {
      outline-style: solid;
      outline-color: var(--pm-color-ring);
    }

    .tab[data-state-disabled] {
      cursor: default;
      opacity: var(--pm-opacity-disabled);
    }

    .tab.stretch {
      flex: 1 1 0%;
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

    .panel {
      width: 100%;
      /* A panel is as wide as its parent. Without content it still takes a row, as a tabpanel does. */
      min-height: 1px;
    }
  }
</style>
