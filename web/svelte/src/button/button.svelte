<script lang="ts">
  import "./look.css"

  import type { Snippet } from "svelte"
  import type { HTMLAnchorAttributes, HTMLAttributes, HTMLButtonAttributes } from "svelte/elements"

  import { cutText } from "../shared/cut-text"
  import { fade } from "../shared/fade"
  import { describedBy, fieldScope } from "../shared/field-scope"
  import { fieldsetAround } from "../shared/fieldset.svelte"
  import { pressable } from "../shared/press.svelte"
  import type { Props, Rest } from "../shared/rest"
  import Spinner from "../spinner/spinner.svelte"
  import Icon from "../theme/icon.svelte"
  import { moving } from "../theme/moving"
  import { report } from "../theme/report"
  import type { IconName } from "../tokens/icons"
  import { buttonDefaults, buttonMotion, type ButtonOptions } from "./look"

  /** Those of every element, and what only a link or only a button has. */
  type Attributes = HTMLAttributes<HTMLElement> &
    Pick<HTMLAnchorAttributes, "download" | "hreflang" | "ping" | "referrerpolicy" | "rel" | "target"> &
    Pick<HTMLButtonAttributes, "form" | "name" | "value" | "popovertarget" | "popovertargetaction">

  let {
    label,
    accessibleName,
    variant = buttonDefaults.variant,
    size = buttonDefaults.size,
    icon,
    iconEnd,
    loading = buttonDefaults.loading,
    disabled = buttonDefaults.disabled,
    href,
    type = buttonDefaults.type,
    onPress,
    ...rest
  }: Props<ButtonOptions, Attributes> = $props()

  const { controlScale, controlFill, spinnerWidth, spinnerScale } = buttonMotion

  const field = fieldScope()
  const fieldset = fieldsetAround()
  /** Whether it dims itself. A Field dims all that stands in it. */
  const isDimmed = $derived((disabled || fieldset.isDisabled) && !field.disabled)
  const isOff = $derived(isDimmed || field.disabled === true)
  /** In the icon sizes the label is not drawn. */
  const isIcon = $derived(size === "iconSm" || size === "icon" || size === "iconLg")

  const press = pressable({
    get disabled() {
      return isOff
    },
    get busy() {
      return loading
    },
    onPress: () => onPress?.(),
    shrink: { variable: "--pm-button-control-scale", transition: controlScale.transition },
  })

  /** What makes it a button, or a link that leads somewhere only while it can be pressed. */
  const own = $derived.by(() => {
    if (href === undefined) return { type, disabled: disabled || field.disabled === true }
    // Whatever the application says of the order of Tab, a disabled link has no place in it, as no disabled button has.
    if (isOff) return { role: "link", "aria-disabled": true, tabindex: undefined }
    return loading ? { role: "link" } : { href }
  })

  const cut = cutText(() => label)

  // A Field may be required, but ARIA knows no button and no link that is.
  const attributes = $derived({
    "data-part": "control",
    ...press.control,
    ...(rest satisfies Rest<ButtonOptions, Attributes>),
    ...describedBy({ description: field.description, error: field.error }, rest),
    ...own,
    class: ["pm-button pm-button-control", rest.class],
    "data-variant": variant,
    "data-size": size,
    "data-state-disabled": isDimmed || undefined,
    "aria-label": accessibleName ?? (isIcon ? label : rest["aria-label"]),
    "aria-busy": loading || undefined,
  })

  // How much of the Spinner is there, from none to all of it, and its scale.
  const end = (movement: { from: number; to: number }) => (loading ? movement.to : movement.from)
  const width = moving(end(spinnerWidth), "place")
  const scale = moving(end(spinnerScale), "place")
  /** On its way back the spring goes a little further than its end. */
  const share = $derived(Math.min(1, Math.max(0, width.value)))
  let control = $state<HTMLElement>()
  /** The gap behind the Spinner, which grows with it. */
  let gap = $state(0)

  $effect(() => {
    if (control) gap = parseFloat(getComputedStyle(control).columnGap) || 0
    width.to(end(spinnerWidth), spinnerWidth.transition)
    scale.to(end(spinnerScale), spinnerScale.transition)
  })

  // A browser takes the focus from a disabled button, and not every one from a link that leads nowhere any more.
  $effect(() => {
    if (isOff && href !== undefined) control?.blur()
  })

  $effect(() => {
    if (isIcon && icon === undefined)
      report(`Button "${label}"`, `the size ${size} shows only an icon, and there is none.`)
  })
</script>

{#snippet drawn(icon: IconName | Snippet)}
  <span data-part="icon" class="pm-button-icon pm-button-label">
    {#if typeof icon === "string"}
      <Icon name={icon} width="100%" height="100%" />
    {:else}
      {@render icon()}
    {/if}
  </span>
{/snippet}

<!-- In the room that the Spinner has so far. The Button itself says that it is busy. -->
{#snippet spinner()}
  {#if loading || share > 0}
    <span
      class="room"
      style:grid-template-columns="minmax(0, {share}fr)"
      style:margin-inline-end={share < 1 ? `${gap * (share - 1)}px` : undefined}
    >
      <span data-part="spinner" class="pm-button-spinner pm-button-label" style:scale={scale.value}>
        <Spinner aria-hidden="true" style="width: 100%; height: 100%" />
      </span>
    </span>
  {/if}
{/snippet}

{#snippet content()}
  {#if isIcon}
    <span class="square">
      <span class="pm-button-icon place">
        {@render spinner()}
        {#if icon !== undefined && share < 1}{@render drawn(icon)}{/if}
      </span>
    </span>
  {:else}
    {@render spinner()}
    {#if icon !== undefined}{@render drawn(icon)}{/if}
    <span class="line">
      <span data-part="label" class="pm-button-label" {...cut.attributes}>{cut.text}</span>
    </span>
    {#if iconEnd !== undefined}{@render drawn(iconEnd)}{/if}
  {/if}
{/snippet}

<!-- Two elements, and not one <svelte:element>: the oldest Svelte puts that in once more when the scripts take
     over a page from a server, and the control loses the focus. -->
{#if href === undefined}
  <button
    bind:this={control}
    {...attributes}
    style:--pm-press-scale={press.scale}
    style:--pm-button-fade={fade(controlFill.transition)}
    {@attach press.shrinks}
    {@attach fieldset.watches}
  >
    {@render content()}
  </button>
{:else}
  <a
    bind:this={control}
    {...attributes}
    style:--pm-press-scale={press.scale}
    style:--pm-button-fade={fade(controlFill.transition)}
    {@attach press.shrinks}
    {@attach fieldset.watches}
  >
    {@render content()}
  </a>
{/if}

<style>
  @layer pickman {
    .pm-button {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      /* As large as its content, also where a parent stretches what stands in it, and never wider than
         that parent. */
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      margin: 0;
      padding-block: 0;
      border: 0;
      vertical-align: middle;
      text-decoration: none;
      transition:
        background-color var(--pm-button-fade),
        box-shadow var(--pm-button-fade);
      scale: var(--pm-press-scale);
      --pm-press-area: var(--pm-button-press-area);
    }

    /* As wide as the Button is high. */
    .square {
      display: grid;
      flex: none;
      place-items: center;
      min-height: inherit;
      aspect-ratio: 1;
    }

    /* The label asks for its whole width, and is content with less. */
    .line {
      display: grid;
      grid-template-columns: minmax(0, max-content);
      min-width: 0;
    }

    .pm-button-label {
      transition: color var(--pm-button-fade);
      /* The line under a link stands where the font wants it, as on the other platforms. */
      text-underline-position: from-font;
    }

    .pm-button-icon,
    .pm-button-spinner {
      display: grid;
      /* So that what stands in it is as large as the contract says, and no larger. */
      grid-template: 100% / 100%;
      flex: none;
    }

    /* So does the drawing of an application, whatever size it was drawn in. */
    .pm-button-icon > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }

    /* The Spinner pushes the icon out, and neither is seen beside the place of the icon. */
    .place {
      display: flex;
      overflow: clip;
    }

    .room {
      display: grid;
      flex: none;
      overflow: clip;
    }
  }
</style>
