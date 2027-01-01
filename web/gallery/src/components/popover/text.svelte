<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger, type PopoverOptions } from "@pickman/svelte/popover"

  import { textStyle } from "../../text-style"
  import Area from "./area.svelte"

  let { open = $bindable(), ...options }: Omit<PopoverOptions, "children"> = $props()
</script>

<Area height={160}>
  <Popover bind:open {...options}>
    <PopoverTrigger>
      <div class="use" data-use="trigger"><Button label="Settings" /></div>
    </PopoverTrigger>
    <PopoverContent>
      <p style={textStyle("body")}>
        The agent reads these rules before each session, and it follows them in every project on this device.
      </p>
    </PopoverContent>
  </Popover>
</Area>

<style>
  .use {
    display: flex;
  }

  p {
    margin: 0;
    color: var(--pm-color-foreground);
  }
</style>
