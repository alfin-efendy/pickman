<script lang="ts">
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, type InputGroupOptions } from "@pickman/svelte/input-group"

  let options: Omit<InputGroupOptions, "children"> = $props()

  let value = $state("-5")
</script>

<InputGroup {...options}>
  <div data-use="input"><Input label="Daily limit" kind="decimal" invalid bind:value /></div>
</InputGroup>

<style>
  [data-use] {
    display: flex;
  }
</style>
