<script lang="ts">
  import type { Snippet } from "svelte"

  import { handOver } from "../shared/content-scope"

  let { children }: { children: Snippet } = $props()

  handOver("Popover", "content", content)
</script>

{#snippet content()}{@render children()}{/snippet}
