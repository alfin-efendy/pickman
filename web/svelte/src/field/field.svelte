<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import { on } from "svelte/events"

  import { errorSaid } from "../shared/field-error"
  import type { ControlOfField } from "../shared/field-scope"
  import { rootOf } from "../shared/held-press"
  import { leadsTo } from "../shared/label-press"
  import { panelAround } from "../shared/panel-around"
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
  const panel = panelAround()
  const isHeard = () => panel?.isOpen ?? true
  const said = errorSaid(element, isHeard)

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
  $effect(() => {
    if (isHeard()) said.hear()
  })

  const holdsFocus = (it: HTMLElement | null) => it !== null && it.contains(rootOf(it).activeElement)

  const leads = leadsTo(element, () => disabled)

  /** Its label takes the focus from nobody who is there already. */
  const leavesFocus: Attachment<HTMLElement> = (label) =>
    on(label, "mousedown", (event) => {
      if (holdsFocus(element())) event.preventDefault()
    })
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
    {@attach leavesFocus}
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

    /* In a panel that is as wide as its content, its width is all the room that the panel allows, and not that of its
       texts: the first column wants that much and needs nothing, and the second one takes what may be left. */
    :global(.pm-panel) .pm-field {
      display: grid;
      grid-template-columns: minmax(0, var(--pm-panel-room)) minmax(0, 1fr);
      align-content: start;
      column-gap: 0;

      & > :global(*) {
        grid-column: 1 / -1;
      }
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
