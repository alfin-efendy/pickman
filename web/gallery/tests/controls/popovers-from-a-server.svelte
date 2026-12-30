<script lang="ts">
  // Popovers that a server renders open, one for each side.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Theme } from "@pickman/svelte/theme"

  const sides = ["top", "right", "bottom", "left"] as const
</script>

<Theme>
  {#each sides as side, at (side)}
    <div id={side} style="position: absolute; left: 400px; top: {100 + at * 160}px">
      <Popover open label="Settings" {side}>
        <PopoverTrigger><Button label="Settings" /></PopoverTrigger>
        <PopoverContent><Button label="Reset" /></PopoverContent>
      </Popover>
    </div>
  {/each}
</Theme>
