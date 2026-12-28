<script lang="ts">
  // Two Switches and two Buttons in a form, which tells what it sends.
  import { Button } from "@pickman/svelte/button"
  import { Switch } from "@pickman/svelte/switch"

  type Props = { onSubmit?: (sent: Record<string, unknown>) => void; loading?: boolean; disabled?: boolean }

  let { onSubmit, loading = false, disabled = false }: Props = $props()

  let sound = $state(true)

  function send(event: SubmitEvent) {
    event.preventDefault()
    onSubmit?.(Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement)))
  }
</script>

<form onsubmit={send}>
  <Switch label="Reduce motion" name="motion" {disabled} />
  <Switch label="Sound" name="sound" bind:checked={sound} data-part="other" />
  <output>{sound ? "loud" : "quiet"}</output>
  <input name="note" value="none" aria-label="Note" />
  <Button type="submit" label="Save" {loading} />
  <Button type="reset" label="Reset" data-part="reset" />
</form>
