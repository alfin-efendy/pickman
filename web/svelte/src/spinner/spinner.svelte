<script lang="ts">
  import "./look.css"

  import type { Props, Rest } from "../shared/rest"
  import { getTheme } from "../theme/get-theme"
  import { looping } from "../theme/looping"
  import { spinnerDefaults, spinnerMotion, type SpinnerOptions } from "./look"

  let { size = spinnerDefaults.size, label, ...rest }: Props<SpinnerOptions> = $props()

  const theme = getTheme()
  const { spinnerTurn, spinnerOpacity } = spinnerMotion
  const turn = looping(
    [spinnerTurn.from, spinnerTurn.to],
    spinnerTurn.transition.duration,
    spinnerTurn.transition.curve,
  )
  const pulse = looping(
    spinnerOpacity.values,
    spinnerOpacity.transition.duration,
    spinnerOpacity.transition.curve,
    "keep",
  )
</script>

<!-- A component that is busy says so itself, and draws a Spinner with aria-hidden="true". -->
<span
  data-part="spinner"
  {...rest satisfies Rest<SpinnerOptions>}
  class={["pm-spinner pm-spinner-spinner", rest.class]}
  data-size={size}
  role="status"
  aria-label={label ?? theme.words.loading}
  style:transform={theme.reduced ? undefined : `rotate(${turn.value}deg)`}
  style:opacity={theme.reduced ? pulse.value : undefined}
>
  <!-- A length of 4 makes a quarter 1. The path begins at the right, so the last quarter ends there. The
  track leaves out the quarter of the arc, which would be darker on it in a colour one can see through. -->
  <svg width="100%" height="100%" aria-hidden="true">
    <circle class="pm-spinner-track" data-part="track" pathLength="4" stroke-dasharray="3 1" />
    <circle
      class="pm-spinner-arc"
      data-part="arc"
      pathLength="4"
      stroke-dasharray="1 3"
      stroke-dashoffset="1"
    />
  </svg>
</span>

<style>
  @layer pickman {
    span {
      display: inline-block;
      flex: none;
    }

    svg {
      display: block;
    }

    circle {
      cx: 50%;
      cy: 50%;
      fill: none;
      stroke: currentColor;
    }

    /* The line stands inside the edge, so its middle is half of it further in. */
    .pm-spinner-track {
      r: calc(50% - var(--pm-spinner-track-line-width) / 2);
    }

    .pm-spinner-arc {
      r: calc(50% - var(--pm-spinner-arc-line-width) / 2);
    }
  }
</style>
