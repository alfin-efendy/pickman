<script lang="ts">
  import "./look.css"

  import { cutText } from "../shared/cut-text"
  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { fieldsetAround } from "../shared/fieldset.svelte"
  import { pressable } from "../shared/press.svelte"
  import type { Props, Rest } from "../shared/rest"
  import Icon from "../theme/icon.svelte"
  import { report } from "../theme/report"
  import { toggleDefaults, toggleMotion, type ToggleOptions } from "./look"

  let {
    label,
    labelHidden = toggleDefaults.labelHidden,
    pressed = $bindable(toggleDefaults.pressed),
    onPressedChange,
    variant = toggleDefaults.variant,
    size = toggleDefaults.size,
    icon,
    disabled = toggleDefaults.disabled,
    ...rest
  }: Props<ToggleOptions> = $props()

  const { controlScale, controlFill } = toggleMotion

  const field = fieldScope()
  const fieldset = fieldsetAround()
  /** Whether it dims itself. A Field dims all that stands in it. */
  const isDimmed = $derived((disabled || fieldset.isDisabled) && !field.disabled)
  const isOff = $derived(isDimmed || field.disabled === true)

  const press = pressable({
    get disabled() {
      return isOff
    },
    onPress() {
      pressed = !pressed
      onPressedChange?.(pressed)
    },
    shrink: { variable: "--pm-toggle-control-scale", transition: controlScale.transition },
  })

  const cut = cutText(() => label)

  $effect(() => {
    if (labelHidden && icon === undefined)
      report(`Toggle "${label}"`, "labelHidden is true, and there is no icon.")
  })
</script>

<button
  data-part="control"
  {...press.control}
  {...rest satisfies Rest<ToggleOptions>}
  {...describedBy({ description: field.description, error: field.error }, rest)}
  type="button"
  disabled={disabled || field.disabled === true}
  class={["pm-toggle pm-toggle-control", rest.class]}
  data-variant={variant}
  data-size={size}
  data-label-hidden={labelHidden || undefined}
  data-pressed={pressed || undefined}
  data-state-disabled={isDimmed || undefined}
  aria-pressed={pressed}
  aria-label={labelHidden ? label : rest["aria-label"]}
  style:--pm-press-scale={press.scale}
  style:--pm-toggle-fade={fade(controlFill.transition)}
  {@attach press.shrinks}
  {@attach fieldset.watches}
>
  {#if icon !== undefined}
    <span data-part="icon" class="pm-toggle-icon pm-toggle-label">
      {#if typeof icon === "string"}
        <Icon name={icon} width="100%" height="100%" />
      {:else}
        {@render icon()}
      {/if}
    </span>
  {/if}
  {#if !labelHidden}
    <span class="line">
      <span data-part="label" class="pm-toggle-label" {...cut.attributes}>{cut.text}</span>
    </span>
  {/if}
</button>

<style>
  @layer pickman {
    .pm-toggle {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      margin: 0;
      padding-block: 0;
      border: 0;
      vertical-align: middle;
      text-decoration: none;
      transition:
        background-color var(--pm-toggle-fade),
        box-shadow var(--pm-toggle-fade);
      scale: var(--pm-press-scale);
      --pm-press-area: var(--pm-toggle-press-area);
    }

    /* When labelHidden, the control is as wide as it is high. */
    .pm-toggle[data-label-hidden="true"] {
      aspect-ratio: 1;
    }

    .line {
      display: grid;
      grid-template-columns: minmax(0, max-content);
      min-width: 0;
    }

    .pm-toggle-label {
      transition: color var(--pm-toggle-fade);
    }

    .pm-toggle-icon {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }

    .pm-toggle-icon > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
</style>
