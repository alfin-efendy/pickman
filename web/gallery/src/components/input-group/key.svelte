<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons, type InputGroupOptions } from "@pickman/svelte/input-group"

  let options: Omit<InputGroupOptions, "children"> = $props()
</script>

<InputGroup {...options}>
  <div data-use="input"><Input label="API key" mono readOnly value="hk-•••••••••7f2c" /></div>
  <InputGroupEndButtons>
    <div data-use="show"><Button label="Show key" variant="ghost" size="iconSm" icon="eye" /></div>
    <div data-use="replace"><Button label="Replace" variant="secondary" size="sm" /></div>
  </InputGroupEndButtons>
</InputGroup>

<style>
  [data-use] {
    display: flex;
  }
</style>
