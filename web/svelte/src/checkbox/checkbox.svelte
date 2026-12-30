<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"

  import ChoiceRow from "../shared/choice-row.svelte"
  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { fieldsetAround } from "../shared/fieldset.svelte"
  import { pressable } from "../shared/press.svelte"
  import { onReset } from "../shared/reset"
  import type { InAForm, Props, Rest } from "../shared/rest"
  import { checkboxDefaults, checkboxMotion, type CheckboxOptions } from "./look"
  import Mark from "./mark.svelte"

  let {
    id,
    label,
    labelHidden = checkboxDefaults.labelHidden,
    description,
    checked = $bindable(checkboxDefaults.checked),
    onCheckedChange,
    mixed = $bindable(checkboxDefaults.mixed),
    onMixedChange,
    invalid = checkboxDefaults.invalid,
    disabled = checkboxDefaults.disabled,
    name,
    value,
    ...rest
  }: Props<CheckboxOptions, InAForm> = $props()

  const { squareScale, squareFill } = checkboxMotion

  const field = fieldScope({
    get id() {
      return id
    },
    takesFor: true,
  })
  const fieldset = fieldsetAround()
  /** Whether it dims itself. A Field dims all that stands in it. */
  const isDimmed = $derived((disabled || fieldset.isDisabled) && !field.disabled)
  const isOff = $derived(isDimmed || field.disabled === true)

  const press = pressable({
    get disabled() {
      return isOff
    },
    keys: ["Space"],
    onPress() {
      if (mixed) {
        mixed = false
        onMixedChange?.(false)
        if (checked) return
      }
      checked = !checked
      onCheckedChange?.(checked)
    },
    shrink: { variable: "--pm-checkbox-square-scale", transition: squareScale.transition },
  })

  const start = untrack(() => ({ checked, mixed }))
</script>

{#snippet mark()}
  <Mark shape={mixed ? "line" : checked ? "check" : undefined} />
{/snippet}

{#snippet sent()}
  {#if name !== undefined && checked}
    <input
      type="hidden"
      {name}
      form={rest.form}
      value={value ?? "on"}
      disabled={disabled || field.disabled === true}
    />
  {/if}
{/snippet}

<ChoiceRow
  name="pm-checkbox"
  part="square"
  {press}
  {label}
  {labelHidden}
  {description}
  {mark}
  over={sent}
  fades={fade(squareFill.transition)}
  row={{
    "data-part": "row",
    ...(rest satisfies Rest<CheckboxOptions, InAForm>),
    class: ["pm-checkbox pm-checkbox-row checkbox", rest.class],
    "data-choice-checked": checked || undefined,
    "data-choice-mixed": mixed || undefined,
    "data-state-error": invalid || field.error !== undefined || undefined,
    "data-state-disabled": isDimmed || undefined,
  }}
  control={{
    "data-part": "square",
    ...describedBy(field, { ...rest, "aria-invalid": invalid || rest["aria-invalid"] }),
    "aria-labelledby": rest["aria-labelledby"],
    id: id ?? field.id,
    role: "checkbox",
    disabled: disabled || field.disabled === true,
    form: rest.form,
    "aria-checked": mixed ? "mixed" : checked,
  }}
  attach={(element) => {
    const ends = [onReset(() => ({ checked, mixed } = start))(element), fieldset.watches(element)]
    return () => ends.forEach((end) => end?.())
  }}
/>
