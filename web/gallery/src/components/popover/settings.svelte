<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger, type PopoverOptions } from "@pickman/svelte/popover"

  import Area from "./area.svelte"

  let { open = $bindable(), ...options }: Omit<PopoverOptions, "children"> = $props()
</script>

<Area height={320} outside>
  <Popover bind:open {...options}>
    <PopoverTrigger>
      <div class="use" data-use="trigger"><Button label="Settings" /></div>
    </PopoverTrigger>
    <PopoverContent>
      <div class="row">
        <div class="use" data-use="reset"><Button label="Reset" variant="outline" size="sm" /></div>
        <div class="use" data-use="apply"><Button label="Apply" size="sm" /></div>
      </div>
    </PopoverContent>
  </Popover>
</Area>

<style>
  .use {
    display: flex;
  }

  .row {
    display: flex;
    gap: var(--pm-space-s8);
  }
</style>
