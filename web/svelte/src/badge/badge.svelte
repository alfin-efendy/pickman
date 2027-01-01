<script lang="ts">
  import "./look.css"

  import { untrack } from "svelte"

  import { cutText } from "../shared/cut-text"
  import Exchange, { widthOf } from "../shared/exchange.svelte"
  import { fade } from "../shared/fade"
  import type { Props, Rest } from "../shared/rest"
  import Spinner from "../spinner/spinner.svelte"
  import Icon from "../theme/icon.svelte"
  import { looping } from "../theme/looping"
  import { badgeDefaults, badgeMotion, type BadgeOptions } from "./look"

  let {
    label,
    variant = badgeDefaults.variant,
    icon,
    loading = badgeDefaults.loading,
    live = badgeDefaults.live,
    ...rest
  }: Props<BadgeOptions> = $props()

  const { badgeFill, badgeOpacity, badgeWidth } = badgeMotion
  const leave = {
    y: badgeMotion.labelYWhenTheOldLabelLeaves,
    opacity: badgeMotion.labelOpacityWhenTheOldLabelLeaves,
    blur: badgeMotion.labelBlurWhenTheOldLabelLeaves,
  }
  const enter = {
    y: badgeMotion.labelYWhenTheNewLabelEnters,
    opacity: badgeMotion.labelOpacityWhenTheNewLabelEnters,
    blur: badgeMotion.labelBlurWhenTheNewLabelEnters,
  }

  const pulse = looping(badgeOpacity.values, badgeOpacity.transition.duration, badgeOpacity.transition.curve)
  const cut = cutText(() => label)

  let badge = $state<HTMLElement>()
  /** How wide it was with the label before. */
  let before = 0
  $effect.pre(() => {
    void label
    before = untrack(() => widthOf(badge))
  })
</script>

<span
  bind:this={badge}
  data-part="badge"
  {...rest satisfies Rest<BadgeOptions>}
  class={["pm-badge pm-badge-badge", rest.class]}
  data-variant={variant}
  data-icon={icon === undefined ? undefined : "set"}
  data-loading={loading || undefined}
  data-live={live || undefined}
  role={live ? "status" : undefined}
  aria-label={live ? label : rest["aria-label"]}
  aria-busy={loading || undefined}
  style:--pm-badge-fade={fade(badgeFill.transition)}
  style:opacity={loading ? pulse.value : undefined}
>
  {#if loading}
    <span data-part="spinner" class="pm-badge-spinner pm-badge-label drawing">
      <Spinner aria-hidden="true" style="width: 100%; height: 100%" />
    </span>
  {:else if icon !== undefined}
    <span data-part="icon" class="pm-badge-icon pm-badge-label drawing">
      {#if typeof icon === "string"}
        <Icon name={icon} width="100%" height="100%" />
      {:else}
        {@render icon()}
      {/if}
    </span>
  {/if}
  <span data-part="label" class="pm-badge-label label">
    <Exchange
      content={label}
      {leave}
      {enter}
      width={badgeWidth.transition}
      whole={() => badge}
      before={() => before}
    >
      {#snippet children(text, isOld)}
        <span {...isOld ? { "data-cut-text": "" } : cut.attributes}>{text}</span>
      {/snippet}
    </Exchange>
  </span>
</span>

<style>
  @layer pickman {
    .pm-badge {
      display: inline-flex;
      flex: none;
      align-items: center;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      vertical-align: middle;
      transition:
        background-color var(--pm-badge-fade),
        box-shadow var(--pm-badge-fade);
    }

    .pm-badge-label {
      transition: color var(--pm-badge-fade);
    }

    /* A block, so that no line of another height stands around the text. */
    .label {
      display: grid;
      grid-template-columns: minmax(0, max-content);
      min-width: 0;
      font-variant-numeric: tabular-nums;
    }

    .drawing {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }

    .drawing > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
</style>
