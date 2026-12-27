<script lang="ts">
  import { getTheme } from "@pickman/svelte/theme"

  import { looping } from "../../svelte/src/theme/looping"
  import { moving } from "../../svelte/src/theme/moving"
  import { curves, springs } from "../../svelte/src/tokens/values"

  const theme = getTheme()
  const place = moving(0, "place")
  const pulse = looping([0, 1, 0.5], 400, curves.standard)

  export const move = (target: number) => place.to(target, springs.pill)
</script>

<output id="mode">{theme.mode}</output>
<output id="reduced">{theme.reduced}</output>
<output id="background">{theme.colors.background}</output>
<output id="close">{theme.words.close}</output>
<output id="place">{place.value}</output>
<output id="pulse">{pulse.value}</output>

<!-- The child takes its colour from its parent, and both fade. -->
<div id="fading"><span id="inside">Settings</span></div>
<div id="travelling"></div>

<style>
  #fading,
  #inside {
    transition: all var(--pm-motion-duration-d160) var(--pm-motion-curve-standard);
  }

  #fading {
    border: 1px solid;
    background: var(--pm-color-primary-fill);
    box-shadow: 0 0 var(--pm-space-s4) var(--pm-color-primary-text);
    color: var(--pm-color-foreground);
  }

  #travelling {
    transition: translate 10s linear;
  }
</style>
