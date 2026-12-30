<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"

  import Area from "./area.svelte"

  let { open = $bindable(true) }: { open?: boolean } = $props()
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
