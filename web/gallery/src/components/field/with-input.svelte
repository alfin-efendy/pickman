<script lang="ts">
  import { Field, type FieldOptions } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"

  let options: Omit<FieldOptions, "children"> = $props()

  let value = $state("Alfina")
</script>

<Field {...options}>
  <div data-use="input"><Input bind:value /></div>
</Field>

<style>
  [data-use] {
    display: flex;
  }
</style>
