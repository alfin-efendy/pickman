<script lang="ts">
  import "./look.css"

  import { nextInGroup } from "../behavior/group"
  import { reportEntries, withoutRepeats } from "../shared/entries"
  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { gliding } from "../shared/glide.svelte"
  import { keepFocus } from "../shared/keep-focus.svelte"
  import { reportUnnamed } from "../shared/named"
  import type { Props, Rest } from "../shared/rest"
  import ScrollRow from "../shared/scroll-row.svelte"
  import { report } from "../theme/report"
  import Item from "./item.svelte"
  import { toggleGroupDefaults, toggleGroupMotion, type ToggleGroupOptions } from "./look"

  let {
    id,
    label,
    items,
    multiple = toggleGroupDefaults.multiple,
    value = $bindable(multiple ? [] : toggleGroupDefaults.value),
    onValueChange,
    stretch = toggleGroupDefaults.stretch,
    disabled = toggleGroupDefaults.disabled,
    ...rest
  }: Props<ToggleGroupOptions> = $props()

  const { pillX, pillOpacity, itemColor } = toggleGroupMotion

  const field = fieldScope()
  const isOff = $derived(disabled || field.disabled === true)
  const entries = $derived(withoutRepeats(items))
  const values = $derived(Array.isArray(value) ? value : value == null ? [] : [value])
  /** The chosen item of a group with one choice. */
  const chosen = $derived(multiple ? undefined : entries.find((item) => item.value === values[0])?.value)

  const glide = gliding({
    chosen: () => chosen,
    transition: pillX.transition,
    first: pillOpacity,
    kind: "look",
  })

  /** With several choices, Tab comes back to the item that had the focus last. */
  let last = $state<string>()
  /** The item that stands in the order of Tab. */
  const inOrder = $derived.by(() => {
    const open = entries.filter((item) => !item.disabled)
    const had = multiple ? open.find((item) => item.value === last) : undefined
    return (had ?? open.find((item) => values.includes(item.value)) ?? open[0])?.value
  })

  let list = $state<HTMLElement>()
  keepFocus(
    () => entries,
    () => list,
  )

  function choose(it: string) {
    if (!multiple) {
      if (it === chosen) return
      value = it
      ;(onValueChange as ((value: string) => void) | undefined)?.(it)
      return
    }
    const isIn = (one: string) => values.includes(one) !== (one === it)
    const next = entries.map((item) => item.value).filter(isIn)
    value = next
    ;(onValueChange as ((value: string[]) => void) | undefined)?.(next)
  }

  function key(event: KeyboardEvent, item: (typeof entries)[number]) {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    const next = nextInGroup(entries, item, event.key, { direction: "row", loop: true })
    if (next === undefined) return
    event.preventDefault()
    glide.elementOf(next.value)?.focus()
    if (!multiple) choose(next.value)
  }

  $effect(() => {
    const place = label === undefined ? "ToggleGroup" : `ToggleGroup "${label}"`
    reportEntries(place, items, values)
    const bare = entries.find((item) => item.labelHidden && item.icon === undefined)
    if (bare) report(place, `"${bare.label}" shows only its icon, and there is none.`)
  })
</script>

<!-- A group may be required where it is a radiogroup, but ARIA knows no other group that is. -->
<div
  {...rest satisfies Rest<ToggleGroupOptions>}
  {...describedBy(multiple ? { ...field, required: false } : field, rest)}
  id={id ?? field.id}
  role={multiple ? "group" : "radiogroup"}
  class={["pm-toggle-group", rest.class]}
  data-multiple={multiple || undefined}
  data-stretch={stretch || undefined}
  data-state-disabled={(disabled && !field.disabled) || undefined}
  aria-label={label}
  aria-labelledby={field.label ?? rest["aria-labelledby"]}
  aria-disabled={isOff || undefined}
  style:--pm-toggle-group-fade={fade(itemColor.transition)}
  {@attach reportUnnamed("ToggleGroup", () => ({ label, field: field.label }))}
>
  <div bind:this={list} data-part="list" class="pm-toggle-group-list list">
    <ScrollRow {stretch} kept={() => (chosen === undefined ? undefined : glide.elementOf(chosen))}>
      {#each entries as item (item.value)}
        <Item
          {item}
          isChosen={values.includes(item.value)}
          isOneOfMany={multiple}
          {isOff}
          isInOrder={item.value === inOrder}
          {glide}
          onChoose={() => choose(item.value)}
          onFocus={() => (last = item.value)}
          onKey={(event) => key(event, item)}
        />
      {/each}
    </ScrollRow>
  </div>
</div>

<style>
  @layer pickman {
    .pm-toggle-group {
      display: inline-flex;
      flex: none;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      vertical-align: middle;
    }

    .pm-toggle-group[data-stretch] {
      width: 100%;
    }

    .list {
      display: flex;
      flex: 1;
      min-width: 0;
    }

    /* What the row shows further out is the focus line of an entry, and nothing else. */
    .list:not(:has(:global(:is([data-state-focus], :focus-visible)))) {
      overflow: clip;
    }
  }
</style>
