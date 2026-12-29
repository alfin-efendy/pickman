<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"

  import { nextInGroup } from "../behavior/group"
  import { reportEntries, withoutRepeats } from "../shared/entries"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { gliding } from "../shared/glide.svelte"
  import { keepFocus } from "../shared/keep-focus.svelte"
  import { reportUnnamed } from "../shared/named"
  import { onReset } from "../shared/reset"
  import type { Props, Rest } from "../shared/rest"
  import Item from "./item.svelte"
  import { radioGroupDefaults, radioGroupMotion, type RadioGroupOptions } from "./look"

  let {
    id,
    label,
    items,
    value = $bindable(radioGroupDefaults.value),
    onValueChange,
    invalid = radioGroupDefaults.invalid,
    disabled = radioGroupDefaults.disabled,
    name,
    ...rest
  }: Props<RadioGroupOptions> = $props()

  const field = fieldScope()
  const isOff = $derived(disabled || field.disabled === true)
  const isInvalid = $derived(invalid || field.error !== undefined)
  const entries = $derived(withoutRepeats(items))
  const chosen = $derived(entries.find((item) => item.value === value))
  const inOrder = $derived(chosen && !chosen.disabled ? chosen : entries.find((item) => !item.disabled))

  // It goes sideways as it goes down.
  const glide = gliding({
    chosen: () => chosen?.value,
    transition: radioGroupMotion.dotY.transition,
    first: radioGroupMotion.dotScale,
    kind: "place",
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
    const next = nextInGroup(entries, item, event.key, { direction: "both", loop: true })
    if (next === undefined) return
    event.preventDefault()
    glide.elementOf(next.value)?.focus()
    choose(next.value)
  }

  $effect(() => {
    const place = label === undefined ? "RadioGroup" : `RadioGroup "${label}"`
    reportEntries(place, items, value == null ? [] : [value])
  })

  const start = untrack(() => value)
</script>

<div
  {...rest satisfies Rest<RadioGroupOptions>}
  {...describedBy(field, { ...rest, "aria-invalid": invalid || rest["aria-invalid"] })}
  id={id ?? field.id}
  role="radiogroup"
  class={["pm-radio-group", rest.class]}
  data-invalid={invalid || undefined}
  data-state-disabled={(disabled && !field.disabled) || undefined}
  data-state-error={isInvalid || undefined}
  aria-label={label}
  aria-labelledby={field.label ?? rest["aria-labelledby"]}
  aria-disabled={isOff || undefined}
  {@attach onReset(() => (value = start))}
  {@attach reportUnnamed("RadioGroup", () => ({ label, field: field.label }))}
>
  <div bind:this={list} data-part="list" class="pm-radio-group-list list">
    {#each entries as item (item.value)}
      <Item
        {item}
        isChosen={item === chosen}
        {isInvalid}
        {isOff}
        isInOrder={item === inOrder}
        {glide}
        onChoose={() => choose(item.value)}
        onKey={(event) => key(event, item)}
      />
    {/each}
  </div>
  {#if name !== undefined && chosen}
    <input type="hidden" {name} value={chosen.value} disabled={isOff} />
  {/if}
</div>

<style>
  @layer pickman {
    .pm-radio-group {
      display: inline-block;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      vertical-align: middle;
    }

    .list {
      display: flex;
      flex-direction: column;
    }
  }
</style>
