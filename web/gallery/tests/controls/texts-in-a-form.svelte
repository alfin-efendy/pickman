<script lang="ts">
  // An Input and a Textarea in a form, which tells what it sends, and what each of them holds now.
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { Textarea } from "@pickman/svelte/textarea"

  type Props = {
    onSubmit?: (sent: Record<string, unknown>) => void
    onPress?: (value: unknown) => void
    disabled?: boolean
  }

  let { onSubmit, onPress, disabled = false }: Props = $props()

  let address = $state("harbour at example.com")
  let notes = $state("one\ntwo")

  function send(event: SubmitEvent) {
    event.preventDefault()
    onSubmit?.(Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement)))
  }
</script>

<form onsubmit={send}>
  <Input
    label="Address"
    kind="email"
    name="address"
    bind:value={address}
    onValueChange={onPress}
    {disabled}
  />
  <Textarea
    data-part="other"
    label="Notes"
    name="notes"
    bind:value={notes}
    onValueChange={onPress}
    {disabled}
  />
  <output>{JSON.stringify([address, notes])}</output>
  <Button type="submit" label="Save" />
  <Button type="reset" label="Reset" data-part="reset" />
</form>
