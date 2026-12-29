<script lang="ts">
  import { looping } from "../../../../svelte/src/theme/looping"
  import { curves, durations } from "../../../../svelte/src/tokens/values"
  import { tokensOf } from "../../token-names"
  import Track from "./track.svelte"

  const numbers = Object.values(curves)
  // There and back, slower than anything in the kit, so that the eye can follow it.
  const tracks = tokensOf("motion-curve").map(({ name }, index) => {
    const curve = numbers[index] as (typeof numbers)[number]
    return { name, curve, place: looping([0, 1, 0], 8 * durations.d300, curve) }
  })
</script>

<div class="tracks">
  {#each tracks as { name, curve, place } (name)}
    <Track token={name} numbers={curve.join(", ")} place={place.value} />
  {/each}
</div>

<style>
  .tracks > :global(* + *) {
    margin-top: var(--pm-space-s16);
  }
</style>
