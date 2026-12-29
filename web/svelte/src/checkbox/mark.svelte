<script lang="ts">
  // The check of a Checkbox, or the line of one that is mixed. It draws itself when it enters.
  import { untrack } from "svelte"

  import { curveAt } from "../behavior/curve"
  import { moving } from "../theme/moving"
  import { checkboxMotion } from "./look"

  type Shape = "check" | "line"

  let { shape }: { shape: Shape | undefined } = $props()

  const {
    markOpacityWhenItEnters: fadesIn,
    markOpacityWhenItLeaves: fadesOut,
    markScaleWhenItEnters: grows,
    markScaleWhenItLeaves: shrinks,
    markLength: draws,
  } = checkboxMotion

  // In a square of 12: the check, and a line 8 long.
  const PATHS: Record<Shape, string> = { check: "M2.5 6.5L5 9L9.5 3.5", line: "M2 6H10" }

  const start = untrack(() => shape)
  const opacity = moving(start ? fadesIn.to : fadesOut.to, "look")
  const scale = moving(start ? grows.to : shrinks.to, "place")
  /** The time since it has entered. It waits before it draws itself. */
  const whole = draws.delay + draws.transition.duration
  const time = moving(start ? whole : 0, "place")
  const length = $derived(
    curveAt(draws.transition.curve, Math.max(0, time.value - draws.delay) / draws.transition.duration),
  )

  /** The one that is drawn, also while it leaves. */
  let drawn = $state.raw(start)

  let before = start
  $effect(() => {
    const now = shape
    untrack(() => {
      if (now === before) return
      before = now
      if (now === undefined) {
        opacity.to(fadesOut.to, fadesOut.transition)
        scale.to(shrinks.to, shrinks.transition)
        return
      }
      // One that comes back while it leaves turns round from where it is.
      if (now !== drawn || opacity.value === fadesOut.to) {
        drawn = now
        opacity.jump(fadesIn.from)
        scale.jump(grows.from)
        time.jump(0)
      }
      opacity.to(fadesIn.to, fadesIn.transition)
      scale.to(grows.to, grows.transition)
      time.to(whole, { duration: whole, curve: [0, 0, 1, 1] })
    })
  })
</script>

{#if drawn && (shape || opacity.value > 0)}
  <svg
    data-part="mark"
    class={["pm-checkbox-mark mark", { leaves: !shape }]}
    viewBox="0 0 12 12"
    aria-hidden="true"
    style:opacity={opacity.value === 1 ? undefined : opacity.value}
    style:scale={scale.value === 1 ? undefined : scale.value}
  >
    <!-- With round ends, a line without any length would be a dot. -->
    {#if length > 0}
      <path d={PATHS[drawn]} pathLength="1" stroke-dasharray={length < 1 ? `${length} 1` : undefined} />
    {/if}
  </svg>
{/if}

<style>
  @layer pickman {
    .mark {
      fill: none;
      stroke: currentColor;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    /* No choice holds any more that gives it its colour. */
    .mark.leaves {
      color: var(--pm-color-primary-on);
    }
  }
</style>
