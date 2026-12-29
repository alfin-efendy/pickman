<script lang="ts">
  // A list in which a press on the control of a row changes the places of the rows.
  import { Button } from "@pickman/svelte/button"
  import { Switch } from "@pickman/svelte/switch"

  let { onPress, kind = "button" }: { onPress?: () => void; kind?: "button" | "switch" } = $props()

  let rows = $state(["first", "second", "third"])

  /** The row changes places with the one behind it. */
  function moveDown(row: string) {
    const next = rows.filter((one) => one !== row)
    next.splice(rows.indexOf(row) + 1, 0, row)
    rows = next
    onPress?.()
  }
</script>

{#each rows as row (row)}
  <p>
    {#if kind === "button"}
      <Button id={row} label="Move down" onPress={() => moveDown(row)} />
    {:else}
      <Switch id={row} label="Move down" onCheckedChange={() => moveDown(row)} />
    {/if}
  </p>
{/each}
