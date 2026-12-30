<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger, type PopoverOptions } from "@pickman/svelte/popover"

  import Area from "./area.svelte"

  let { open = $bindable(), ...options }: Omit<PopoverOptions, "children"> = $props()

  const rules = [1, 2, 3, 4, 5, 6, 7, 8]
</script>

<Area height={160}>
  <Popover bind:open {...options}>
    <PopoverTrigger>
      <div class="use" data-use="trigger"><Button label="Settings" /></div>
    </PopoverTrigger>
    <PopoverContent>
      <div class="column">
        {#each rules as rule (rule)}
          <div class="use" data-use="rule{rule}">
            <Button label="Rule {rule}" variant="ghost" size="sm" />
          </div>
        {/each}
      </div>
    </PopoverContent>
  </Popover>
</Area>

<style>
  .use {
    display: flex;
  }

  .column {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--pm-space-s8);
  }
</style>
