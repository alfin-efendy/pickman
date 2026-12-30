<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { untrack } from "svelte"

  import Area from "./area.svelte"

  // Not called `open`: alone in its window it is given the options of the contract with their defaults.
  let { startsOpen = true }: { startsOpen?: boolean } = $props()

  let open = $state(untrack(() => startsOpen))
</script>

<Area height={320} outside>
  <!-- example -->
  <Popover bind:open label="Settings">
    <PopoverTrigger><Button label="Settings" /></PopoverTrigger>
    <PopoverContent>
      <div style="display: flex; gap: var(--pm-space-s8)">
        <Button label="Reset" variant="outline" size="sm" />
        <Button label="Apply" size="sm" onPress={() => (open = false)} />
      </div>
    </PopoverContent>
  </Popover>
  <!-- end of example -->
</Area>
