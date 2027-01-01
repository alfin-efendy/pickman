<script lang="ts">
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, type InputGroupOptions } from "@pickman/svelte/input-group"

  let options: Omit<InputGroupOptions, "children"> = $props()

  let value = $state("25.00")
</script>

<Field data-use="field" label="Daily limit" description="Sessions stop at this amount.">
  <InputGroup {...options}>
    <div data-use="input"><Input kind="decimal" bind:value /></div>
  </InputGroup>
</Field>

<style>
  [data-use] {
    display: flex;
  }
</style>
