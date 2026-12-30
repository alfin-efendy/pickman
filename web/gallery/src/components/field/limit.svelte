<script lang="ts">
  import { Field, type FieldOptions } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup } from "@pickman/svelte/input-group"

  let options: Omit<FieldOptions, "children"> = $props()

  let value = $state("25.00")
  /** Whether the user has left the Input without an amount, and has not written one since. */
  let isMissed = $state(false)

  const isAmount = (text: string) => /^\d+([.,]\d{1,2})?$/.test(text)
  const error = $derived(isMissed ? "Enter an amount of 0 or more." : options.error)
</script>

<Field {...options} {error}>
  <InputGroup data-use="group" start="$" end="per day">
    <div data-use="input">
      <Input
        kind="decimal"
        bind:value
        onValueChange={(text) => {
          if (isAmount(text)) isMissed = false
        }}
        onblur={() => (isMissed = !isAmount(value))}
      />
    </div>
  </InputGroup>
</Field>

<style>
  div {
    display: flex;
  }
</style>
