<script lang="ts">
  import { Card, type CardOptions } from "@pickman/svelte/card"

  import Rows from "./rows.svelte"

  let options: Omit<CardOptions, "children"> = $props()
</script>

<Card {...options}><Rows /></Card>
