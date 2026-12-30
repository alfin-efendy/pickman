<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons, type InputGroupOptions } from "@pickman/svelte/input-group"

  let options: Omit<InputGroupOptions, "children"> = $props()

  let value = $state("40.00")
</script>

<InputGroup {...options}>
  <div data-use="input"><Input label="Daily limit" kind="decimal" disabled bind:value /></div>
  <InputGroupEndButtons>
    <div data-use="reset">
      <Button label="Reset" variant="secondary" size="sm" onPress={() => (value = "25.00")} />
    </div>
  </InputGroupEndButtons>
</InputGroup>

<style>
  [data-use] {
    display: flex;
  }
</style>
