<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import { on } from "svelte/events"

  import { errorSaid } from "../shared/field-error"
  import type { ControlOfField } from "../shared/field-scope"
  import { heldPress, isOff, nameOf, ownIdOf, rootOf, type Target } from "../shared/held-press"
  import { pressFromLabel } from "../shared/label-press"
  import type { Props, Rest } from "../shared/rest"
  import { moving } from "../theme/moving"
  import Control from "./control.svelte"
  import { fieldDefaults, fieldMotion, fieldNumbers, type FieldOptions } from "./look"

  let {
    label,
    description,
    error,
    required = fieldDefaults.required,
    disabled = fieldDefaults.disabled,
    children,
    ...rest
  }: Props<FieldOptions> = $props()

  const { errorOpacity, errorY } = fieldMotion

  const uid = $props.id()

  /** A text without a letter counts as none. */
  const shown = (text: string | null | undefined) => (text?.trim() ? text : undefined)
  const help = $derived(shown(description))
  const fault = $derived(shown(error))

  let root: HTMLElement | undefined
  let control = $state.raw<ControlOfField>()
  /** The element that takes the focus and is announced, or the group around such ones. */
  const element = () => root?.querySelector<HTMLElement>(`[data-field-control="${uid}"]`) ?? null

  const opacity = moving(errorOpacity.to, "look")
  const y = moving(errorY.to, "place")
  const said = errorSaid(element)

  let before = untrack(() => fault)
  $effect(() => {
    if (fault === before) return
    const isNew = before === undefined
    before = fault
    if (fault === undefined) return said.go()
    if (isNew) {
      opacity.jump(errorOpacity.from)
      opacity.to(errorOpacity.to, errorOpacity.transition)
      y.jump(errorY.from)
      y.to(errorY.to, errorY.transition)
    }
    said.appear(fault)
  })

  const holdsFocus = (it: HTMLElement | null) => it !== null && it.contains(rootOf(it).activeElement)

  /** The label does what a Label does, and takes the focus from nobody who is there already. */
  const leads: Attachment<HTMLElement> = (label) => {
    function controlOf(at: Element): Target | undefined {
      const it = element()
      if (disabled || !label.contains(at) || (it && isOff(it))) return undefined
      const own = it && ownIdOf(it)
      return own ? [label, it, own] : [label, it, nameOf(label), it && nameOf(it)]
    }
    const press = heldPress(label, controlOf)
    const ends = [
      on(label, "mousedown", (event) => {
        if (holdsFocus(element())) event.preventDefault()
      }),
      on(label, "click", (event) => {
        const control = controlOf(label)
        if (control && press.allows(event, control)) pressFromLabel(event, element())
        else event.preventDefault()
      }),
      press.end,
    ]
    return () => ends.forEach((end) => end())
  }
</script>

<div
  bind:this={root}
  data-part="root"
  {...rest satisfies Rest<FieldOptions>}
  class={["pm-field pm-field-root", { roomy: control?.isRadioGroup }, rest.class]}
  data-state-disabled={disabled || undefined}
  style:--pm-field-radio-group-gap="{fieldNumbers.radioGroupGap}px"
  {@attach said.watches}
>
  <!-- A control with this name says it itself, and nobody hears it a second time. -->
  <label
    data-part="label"
    id="{uid}-label"
    class="pm-field-label text"
    for={control?.takesFor ? (control.id ?? `${uid}-control`) : undefined}
    aria-hidden={control?.takesLabel || undefined}
    {@attach leads}
  >
    {label}
  </label>
  <Control
    bind:control
    key={uid}
    id="{uid}-control"
    label={shown(label) && `${uid}-label`}
    description={help && `${uid}-description`}
    error={fault && `${uid}-error`}
    {required}
    {disabled}
    {children}
  />
  {#if fault !== undefined}
    <!-- What speaks is another region, which stands on the page before the error comes. -->
    <p
      data-part="error"
      id="{uid}-error"
      class="pm-field-error text below"
      role="status"
      aria-live="off"
      style:opacity={opacity.value === 1 ? undefined : opacity.value}
      style:translate={y.value === 0 ? undefined : `0 ${y.value}px`}
    >
      {fault}
    </p>
  {:else if help !== undefined}
    <p
      data-part="description"
      id="{uid}-description"
      class="pm-field-description text below"
      aria-hidden={control !== undefined || undefined}
    >
      {help}
    </p>
  {/if}
</div>

<style>
  @layer pickman {
    .pm-field {
      display: flex;
      flex-direction: column;
      width: 100%;
      min-width: 0;
    }

    .roomy {
      gap: var(--pm-field-radio-group-gap);
    }

    .text {
      margin: 0;
      overflow-wrap: break-word;
    }

    /* Beside its text, nothing of it is pressed. */
    label {
      width: fit-content;
      max-width: 100%;
    }

    .below {
      font-variant-numeric: tabular-nums;
    }
  }
</style>
