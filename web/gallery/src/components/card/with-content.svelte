<script lang="ts">
  import { Card } from "@pickman/svelte/card"

  import type { Values } from "../../options"

  let { options = {}, emit }: Values = $props()
</script>

<Card {...options}>
  <span></span>
</Card>
