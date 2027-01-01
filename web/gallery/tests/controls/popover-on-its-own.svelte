<script lang="ts">
  // Popovers of an application that does not keep whether they are open: it gives no `open`, or only the one
  // at the start.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"

  let { start, onPress }: { start?: boolean; onPress?: (open: boolean) => void } = $props()
</script>

{#snippet inside()}
  <PopoverTrigger><Button data-part="control" label="Settings" /></PopoverTrigger>
  <PopoverContent><Button data-part="first" label="First" /></PopoverContent>
{/snippet}

{#if start === undefined}
  <Popover label="Settings" onOpenChange={onPress}>{@render inside()}</Popover>
{:else}
  <Popover label="Settings" open={start} onOpenChange={onPress}>{@render inside()}</Popover>
{/if}
