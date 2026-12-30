<script lang="ts">
  // Fields in a form of HTML, one of them around an Input Group.
  import { Button } from "@pickman/svelte/button"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons } from "@pickman/svelte/input-group"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"

  let { onPress, onSubmit }: { onPress?: () => void; onSubmit?: () => void } = $props()

  const items = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ]
  let limit = $state("25.00")
  let mode = $state<string | null>("a")
  let isOn = $state(true)
</script>

<form
  onsubmit={(event) => {
    event.preventDefault()
    onSubmit?.()
  }}
>
  <Field label="Daily limit">
    <InputGroup start="$">
      <Input name="limit" bind:value={limit} />
      <InputGroupEndButtons>
        <Button data-part="reset" label="Reset" size="sm" onPress={() => onPress?.()} />
      </InputGroupEndButtons>
    </InputGroup>
  </Field>
  <Field label="Mode"><RadioGroup name="mode" {items} bind:value={mode} /></Field>
  <Field label="Sounds"><Switch label="On" name="on" bind:checked={isOn} /></Field>
</form>
