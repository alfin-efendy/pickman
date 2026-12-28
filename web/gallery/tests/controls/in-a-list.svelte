<script lang="ts">
  // A page that is longer than its window, so that a finger scrolls it.
  import { Button } from "@pickman/svelte/button"
  import { Switch } from "@pickman/svelte/switch"

  let { onPress, kind = "button" }: { onPress?: () => void; kind?: "button" | "switch" } = $props()
</script>

<div>
  {#if kind === "button"}
    <Button label="Delete" size="lg" {onPress} />
  {:else}
    <Switch label="Reduce motion" onCheckedChange={() => onPress?.()} />
  {/if}
</div>

<style>
  div {
    box-sizing: border-box;
    height: 2400px;
    padding-top: 400px;
  }
</style>
