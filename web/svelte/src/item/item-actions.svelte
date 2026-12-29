<script lang="ts">
  import { untrack, type Snippet } from "svelte"

  import { handOver } from "../shared/content-scope"

  let { children }: { children: Snippet } = $props()

  handOver(
    "Item",
    "actions",
    untrack(() => children),
  )
</script>
