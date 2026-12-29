<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Card, CardFooter, type CardOptions } from "@pickman/svelte/card"

  import Rows from "./rows.svelte"

  let options: Omit<CardOptions, "children"> = $props()
</script>

<Card {...options}>
  <Rows />
  <CardFooter>
    <div data-use="save"><Button label="Save changes" /></div>
  </CardFooter>
</Card>
