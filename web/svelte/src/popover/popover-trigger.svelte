<script lang="ts">
  import type { Snippet } from "svelte"

  import { handOver } from "../shared/content-scope"

  let { children }: { children: Snippet } = $props()

  handOver("Popover", "trigger", trigger)
</script>

{#snippet trigger()}{@render children()}{/snippet}
