<script lang="ts">
  import { Badge } from "@pickman/svelte/badge"
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons, type InputGroupOptions } from "@pickman/svelte/input-group"

  let options: Omit<InputGroupOptions, "children"> = $props()

  let value = $state("40.00")
  let events = $state(0)
  const count = () => void events++
</script>

<InputGroup {...options}>
  <div data-use="input">
    <Input label="Daily limit" kind="decimal" disabled onValueChange={count} onSubmit={count} bind:value />
  </div>
  <InputGroupEndButtons>
    <div data-use="reset">
      <Button label="Reset" variant="secondary" size="sm" onPress={() => (value = "25.00")} />
    </div>
  </InputGroupEndButtons>
</InputGroup>
<div data-use="count"><Badge label="{events} events" /></div>

<style>
  [data-use] {
    display: flex;
  }

  [data-use="count"] {
    margin-top: var(--pm-space-s12);
  }
</style>
