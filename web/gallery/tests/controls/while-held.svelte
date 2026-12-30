<script lang="ts">
  // Every kind of control in a form, which something disables and enables again while the user holds it. All that a
  // press may do is told.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Props = {
    kind?: string
    fieldset?: boolean
    /** By the application itself. Of a group, all of it, and of Tabs, every tab. */
    disabled?: boolean
    /** Of a Button. */
    loading?: boolean
    onPress?: (value: unknown) => void
    onOther?: () => void
    onSubmit?: () => void
  }

  let {
    kind = "button",
    fieldset = false,
    disabled = false,
    loading = false,
    onPress,
    onOther,
    onSubmit,
  }: Props = $props()

  const items = [
    { value: "one", label: "One" },
    { value: "two", label: "Two" },
  ]
  const onclick = () => onOther?.()
  const press = () => onPress?.("pressed")

  function send(event: SubmitEvent) {
    event.preventDefault()
    onSubmit?.()
  }
</script>

<form onsubmit={send}>
  <fieldset disabled={fieldset}>
    {#if kind === "button"}
      <Button label="Two" type="submit" {disabled} {loading} {onclick} onPress={press} />
    {:else if kind === "link"}
      <Button label="Two" href="#two" {disabled} {loading} {onclick} onPress={press} />
    {:else if kind === "switch"}
      <Switch label="Two" {disabled} {onclick} onCheckedChange={onPress} />
    {:else if kind === "toggle"}
      <Toggle label="Two" {disabled} {onclick} onPressedChange={onPress} />
    {:else if kind === "checkbox"}
      <Checkbox label="Two" {disabled} {onclick} onCheckedChange={onPress} />
    {:else if kind === "radio-group"}
      <RadioGroup label="Group" {items} value="one" {disabled} {onclick} onValueChange={onPress} />
    {:else if kind === "toggle-group"}
      <ToggleGroup label="Group" {items} value="one" {disabled} {onclick} onValueChange={onPress} />
    {:else if kind === "tabs"}
      <Tabs
        label="Group"
        items={items.map((item) => ({ ...item, disabled }))}
        value="one"
        {onclick}
        onValueChange={onPress}
      />
    {:else}
      <Popover label="More" onOpenChange={onPress}>
        <PopoverTrigger><Button label="Two" {disabled} {onclick} /></PopoverTrigger>
        <PopoverContent>Nothing to set.</PopoverContent>
      </Popover>
    {/if}
  </fieldset>
</form>
