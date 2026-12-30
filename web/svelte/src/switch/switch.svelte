<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"

  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { fieldsetAround } from "../shared/fieldset.svelte"
  import { pressable } from "../shared/press.svelte"
  import { onReset } from "../shared/reset"
  import type { InAForm, Props, Rest } from "../shared/rest"
  import { moving } from "../theme/moving"
  import { switchDefaults, switchMotion, type SwitchOptions } from "./look"

  let {
    id,
    label,
    checked = $bindable(switchDefaults.checked),
    onCheckedChange,
    disabled = switchDefaults.disabled,
    name,
    ...rest
  }: Props<SwitchOptions, InAForm> = $props()

  const { thumbX, thumbScale, trackFill } = switchMotion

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
      checked = !checked
      onCheckedChange?.(checked)
    },
    shrink: { variable: "--pm-switch-thumb-scale", transition: thumbScale.transition },
  })

  const end = () => (checked ? thumbX.to : thumbX.from)
  const x = moving(untrack(end), "place")
  $effect(() => x.to(end(), thumbX.transition))

  /** A reset of the form brings this back. As with a control of HTML, it tells no event. */
  const start = untrack(() => checked)
  const resets = onReset(() => (checked = start))
</script>

<button
  id={id ?? field.id}
  data-part="track"
  {...press.control}
  {...rest satisfies Rest<SwitchOptions, InAForm>}
  {...describedBy(field, rest)}
  type="button"
  role="switch"
  disabled={disabled || field.disabled === true}
  class={["pm-switch pm-switch-track", rest.class]}
  data-choice-checked={checked || undefined}
  data-state-disabled={isDimmed || undefined}
  aria-checked={checked}
  aria-label={label}
  style:--pm-switch-fade={fade(trackFill.transition)}
  {@attach resets}
  {@attach fieldset.watches}
>
  <span
    data-part="thumb"
    class="pm-switch-thumb"
    style:--pm-switch-x="{x.value}px"
    style:--pm-switch-thumb-fade={fade()}
    style:scale={press.scale}
    {@attach press.shrinks}
  ></span>
  {#if name !== undefined && checked}
    <input type="hidden" {name} form={rest.form} value="on" disabled={disabled || field.disabled === true} />
  {/if}
</button>

<style>
  @layer pickman {
    .pm-switch {
      display: inline-flex;
      flex: none;
      align-items: center;
      /* A parent does not stretch it. */
      height: fit-content;
      margin: 0;
      padding-block: 0;
      border: 0;
      vertical-align: middle;
      transition:
        background-color var(--pm-switch-fade),
        box-shadow var(--pm-switch-fade);
      --pm-press-area: var(--pm-switch-press-area);
    }

    .pm-switch-thumb {
      flex: none;
      translate: var(--pm-switch-x);
      transition: background-color var(--pm-switch-thumb-fade);
    }

    /* Its end lies on the left where one reads from right to left. */
    .pm-switch-thumb:dir(rtl) {
      translate: calc(-1 * var(--pm-switch-x));
    }
  }
</style>
