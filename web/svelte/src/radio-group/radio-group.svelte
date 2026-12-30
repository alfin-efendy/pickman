<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"

  import { nextInGroup } from "../behavior/group"
  import { isForGroup, reportEntries, withoutRepeats } from "../shared/entries"
  import { describedBy, fieldScope, namedBy } from "../shared/field-scope"
  import { fieldsetAround } from "../shared/fieldset.svelte"
  import { gliding } from "../shared/glide.svelte"
  import { keepsFocus } from "../shared/keep-focus"
  import { reportUnnamed } from "../shared/named"
  import { onReset } from "../shared/reset"
  import type { InAForm, Props, Rest } from "../shared/rest"
  import { tabStop } from "../shared/tab-stop.svelte"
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
  }: Props<RadioGroupOptions, InAForm> = $props()

  const field = fieldScope({ takesLabel: true, isRadioGroup: true })
  const fieldset = fieldsetAround()
  /** Whether it dims itself. A Field dims all that stands in it. */
  const isDimmed = $derived((disabled || fieldset.isDisabled) && !field.disabled)
  const isOff = $derived(isDimmed || field.disabled === true)
  const isInvalid = $derived(invalid || field.error !== undefined)
  const entries = $derived(withoutRepeats(items))
  const chosen = $derived(entries.find((item) => item.value === value))
  const stop = tabStop({ entries: () => entries, chosen: () => (chosen ? [chosen.value] : []) })

  let list = $state<HTMLElement>()
  // It goes sideways as it goes down.
  const glide = gliding({
    chosen: () => chosen?.value,
    values: () => entries.map((item) => item.value),
    within: () => list,
    transition: radioGroupMotion.dotY.transition,
    first: radioGroupMotion.dotScale,
    kind: "place",
  })

  function choose(it: string) {
    if (it === chosen?.value) return
    value = it
    onValueChange?.(it)
  }

  function key(event: KeyboardEvent, item: (typeof entries)[number]) {
    if (!isForGroup(event)) return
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
  {...rest satisfies Rest<RadioGroupOptions, InAForm>}
  {...describedBy(field, { ...rest, "aria-invalid": invalid || rest["aria-invalid"] })}
  id={id ?? field.id}
  role="radiogroup"
  class={["pm-radio-group", rest.class]}
  data-invalid={invalid || undefined}
  data-state-disabled={isDimmed || undefined}
  data-state-error={isInvalid || undefined}
  aria-label={label}
  aria-labelledby={namedBy(field, rest)}
  aria-disabled={isOff || undefined}
  {@attach onReset(() => (value = start))}
  {@attach fieldset.watches}
  {@attach reportUnnamed("RadioGroup", () => ({ label, field: field.label }))}
>
  <div
    bind:this={list}
    data-part="list"
    class="pm-radio-group-list list"
    {@attach keepsFocus(() => (stop.value === undefined ? undefined : glide.elementOf(stop.value)))}
  >
    {#each entries as item (item.value)}
      <Item
        {item}
        isChosen={item === chosen}
        {isInvalid}
        {isOff}
        isBarred={disabled || field.disabled === true}
        {stop}
        {glide}
        onChoose={() => choose(item.value)}
        onKey={(event) => key(event, item)}
      />
    {/each}
  </div>
  {#if name !== undefined && chosen}
    <input
      type="hidden"
      {name}
      form={rest.form}
      value={chosen.value}
      disabled={disabled || field.disabled === true}
    />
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
