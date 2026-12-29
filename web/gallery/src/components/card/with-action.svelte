<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Card, CardAction, type CardOptions } from "@pickman/svelte/card"

  import { textStyle } from "../../text-style"

  let options: Omit<CardOptions, "children"> = $props()
</script>

<Card {...options}>
  <CardAction>
    <div data-use="add"><Button label="Add command" variant="outline" size="sm" /></div>
  </CardAction>
  <p style={textStyle("body")}>None yet. The agent asks before every command.</p>
</Card>

<style>
  p {
    margin: 0;
    color: var(--pm-color-muted-foreground);
  }

  [data-use] {
    display: flex;
  }
</style>
