<script lang="ts">
  // Two Checkboxes and a Radio Group in a form, which tells what it sends and what the user changes.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { RadioGroup } from "@pickman/svelte/radio-group"

  type Props = {
    onSubmit?: (sent: Record<string, unknown>) => void
    onPress?: (value: unknown) => void
    disabled?: boolean
  }

  let { onSubmit, onPress, disabled = false }: Props = $props()

  function send(event: SubmitEvent) {
    event.preventDefault()
    onSubmit?.(Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement)))
  }
</script>

<form onsubmit={send}>
  <Checkbox label="Read files" name="read" value="files" onCheckedChange={onPress} {disabled} />
  <Checkbox
    label="Write files"
    name="write"
    checked
    mixed
    onCheckedChange={onPress}
    onMixedChange={onPress}
    {disabled}
  />
  <RadioGroup
    label="Where"
    name="where"
    items={[
      { value: "project", label: "This project" },
      { value: "everywhere", label: "Everywhere" },
    ]}
    value="project"
    onValueChange={onPress}
    {disabled}
  />
  <Button type="submit" label="Save" />
  <Button type="reset" label="Reset" data-part="reset" />
</form>
