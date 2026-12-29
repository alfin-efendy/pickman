<script lang="ts">
  import { getTheme } from "@pickman/svelte/theme"

  import { moving } from "../../../../svelte/src/theme/moving"
  import { durations, springs } from "../../../../svelte/src/tokens/values"
  import Track from "./track.svelte"

  const theme = getTheme()
  const tracks = Object.entries(springs).map(([name, spring]) => ({
    name,
    spring,
    place: moving(0, "place"),
  }))
  let end = 0

  /** All go to the other end at the same moment, so that the eye can compare them. */
  function turn() {
    end = 1 - end
    for (const { place, spring } of tracks) place.to(end, spring)
  }

  $effect(() => {
    if (theme.reduced) return
    turn()
    // Long enough for the slowest one to arrive.
    const turns = setInterval(turn, 4 * durations.d300)
    return () => clearInterval(turns)
  })
</script>

<div class="tracks">
  {#each tracks as { name, spring, place } (name)}
    <Track
      token="--pm-motion-spring-{name}"
      numbers="stiffness {spring.stiffness}, damping {spring.damping}, mass {spring.mass}"
      place={place.value}
    />
  {/each}
</div>

<style>
  .tracks > :global(* + *) {
    margin-top: var(--pm-space-s16);
  }
</style>
