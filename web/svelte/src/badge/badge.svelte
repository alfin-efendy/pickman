<script lang="ts">
  import "./look.css"

  import Exchange from "../shared/exchange.svelte"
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

  const {
    badgeFill,
    badgeOpacity,
    labelYWhenANewLabelLeaves: leaveMotion,
    labelYWhenANewLabelEnters: enterMotion,
    badgeWidth: widthMotion,
    labelBlur: blurMotion,
  } = badgeMotion

  const pulse = looping(badgeOpacity.values, badgeOpacity.transition.duration, badgeOpacity.transition.curve)

  const exchangeLeave = {
    from: leaveMotion.from,
    to: leaveMotion.to,
    transition: leaveMotion.transition,
  }
  const exchangeEnter = {
    from: enterMotion.from,
    transition: enterMotion.transition,
  }
  const exchangeWidth = {
    transition: widthMotion.transition,
  }
  const exchangeBlur = {
    from: blurMotion.from,
    to: blurMotion.to,
    transition: blurMotion.transition,
  }
</script>

<span
  data-part="badge"
  {...rest satisfies Rest<BadgeOptions>}
  class={["pm-badge pm-badge-badge", rest.class]}
  data-variant={variant}
  data-loading={loading || undefined}
  role={live ? "status" : undefined}
  aria-live={live ? "polite" : undefined}
  aria-label={live ? label : undefined}
  aria-busy={(live && loading) || undefined}
  style:--pm-badge-fade={fade(badgeFill.transition)}
  style:opacity={loading ? pulse.value : undefined}
>
  {#if loading}
    <span data-part="spinner" class="pm-badge-spinner">
      <Spinner aria-hidden="true" style="width: 100%; height: 100%" />
    </span>
  {:else if icon !== undefined}
    <span data-part="icon" class="pm-badge-icon">
      {#if typeof icon === "string"}
        <Icon name={icon} width="100%" height="100%" />
      {:else}
        {@render icon()}
      {/if}
    </span>
  {/if}
  <span data-part="label" class="pm-badge-label">
    <Exchange
      key={label}
      leave={exchangeLeave}
      enter={exchangeEnter}
      width={exchangeWidth}
      blur={exchangeBlur}
    >
      {#snippet children(displayed)}
        {displayed}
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
      height: fit-content;
      vertical-align: middle;
      transition:
        background-color var(--pm-badge-fade),
        box-shadow var(--pm-badge-fade);
    }

    .pm-badge-label {
      font-variant-numeric: tabular-nums;
      transition: color var(--pm-badge-fade);
    }

    .pm-badge-icon,
    .pm-badge-spinner {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }
  }
</style>
