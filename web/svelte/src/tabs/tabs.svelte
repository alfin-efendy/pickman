<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"

  import { nextInGroup } from "../behavior/group"
  import { reportEntries, withoutRepeats } from "../shared/entries"
  import { fade } from "../shared/fade"
  import { gliding } from "../shared/glide.svelte"
  import { keepFocus } from "../shared/keep-focus.svelte"
  import type { Props, Rest } from "../shared/rest"
  import ScrollRow from "../shared/scroll-row.svelte"
  import { moving } from "../theme/moving"
  import { tabsDefaults, tabsMotion, type TabsOptions } from "./look"
  import Panel from "./panel.svelte"
  import Tab from "./tab.svelte"

  let {
    label,
    items,
    value = $bindable(),
    onValueChange,
    variant = tabsDefaults.variant,
    stretch = tabsDefaults.stretch,
    ...rest
  }: Props<TabsOptions> = $props()

  const { pillX, tabColor, panelOpacity, panelY } = tabsMotion

  const uid = $props.id()
  const entries = $derived(withoutRepeats(items))
  const chosen = $derived(value == null ? entries[0] : entries.find((item) => item.value === value))
  const inOrder = $derived(chosen && !chosen.disabled ? chosen : entries.find((item) => !item.disabled))

  // The mark of the variant `line` glides as the pill does.
  const glide = gliding({ chosen: () => chosen?.value, transition: pillX.transition })

  const opacity = moving(panelOpacity.to, "look")
  const y = moving(panelY.to, "place")
  let shown = untrack(() => chosen?.value)
  $effect(() => {
    const now = chosen?.value
    if (now === shown) return
    shown = now
    opacity.jump(panelOpacity.from)
    opacity.to(panelOpacity.to, panelOpacity.transition)
    y.jump(panelY.from)
    y.to(panelY.to, panelY.transition)
  })

  let list = $state<HTMLElement>()
  keepFocus(
    () => entries,
    () => list,
  )

  function choose(it: string) {
    if (it === chosen?.value) return
    value = it
    onValueChange?.(it)
  }

  function key(event: KeyboardEvent, item: (typeof entries)[number]) {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    const next = nextInGroup(entries, item, event.key, { direction: "row", loop: true })
    if (next === undefined) return
    event.preventDefault()
    glide.elementOf(next.value)?.focus()
    choose(next.value)
  }

  $effect(() => reportEntries(`Tabs "${label}"`, items, value == null ? [] : [value]))
</script>

<div
  {...rest satisfies Rest<TabsOptions>}
  class={["pm-tabs", rest.class]}
  data-variant={variant}
  data-stretch={stretch || undefined}
  style:--pm-tabs-fade={fade(tabColor.transition)}
>
  <div bind:this={list} data-part="list" class="pm-tabs-list list" role="tablist" aria-label={label}>
    {#if variant === "line"}
      <span data-part="listLine" class="pm-tabs-list-line line" aria-hidden="true"></span>
    {/if}
    <ScrollRow {stretch} kept={() => (chosen ? glide.elementOf(chosen.value) : undefined)}>
      {#each entries as item, index (item.value)}
        <Tab
          id="{uid}-tab-{index}"
          panel={item === chosen ? `${uid}-panel` : undefined}
          {item}
          {variant}
          isChosen={item === chosen}
          isInOrder={item === inOrder}
          {glide}
          onChoose={() => choose(item.value)}
          onKey={(event) => key(event, item)}
        />
      {/each}
    </ScrollRow>
  </div>
  {#if chosen}
    {#key chosen.value}
      <Panel
        id="{uid}-panel"
        tab="{uid}-tab-{entries.indexOf(chosen)}"
        value={chosen.value}
        {opacity}
        {y}
        children={chosen.content}
      />
    {/key}
  {/if}
</div>

<style>
  @layer pickman {
    .pm-tabs {
      display: flex;
      flex-direction: column;
      width: 100%;
      /* The distance to the panel, which is that between two cards of a page. */
      gap: var(--pm-space-s24);
    }

    /* Below the breakpoint `compact`. */
    @media (width < 640px) {
      .pm-tabs {
        gap: var(--pm-space-s16);
      }
    }

    .list {
      display: flex;
      position: relative;
      width: fit-content;
      max-width: 100%;
    }

    .pm-tabs[data-stretch] > .list {
      width: 100%;
    }

    .line {
      position: absolute;
      inset: auto 0 0;
    }

    /* What the row shows further out is the focus line of an entry, and nothing else. */
    .list:not(:has(:global(:is([data-state-focus], :focus-visible)))) {
      overflow: clip;
    }
  }
</style>
