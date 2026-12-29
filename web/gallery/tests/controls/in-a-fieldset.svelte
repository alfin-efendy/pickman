<script lang="ts">
  // A group in a fieldset, which HTML can disable with all that stands in it.
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Props = {
    kind?: "toggle-group" | "tabs" | "radio-group" | "checkbox" | "toggle"
    fieldset?: boolean
    /** The control itself is disabled. Of Tabs, every tab is. */
    disabled?: boolean
    onPress?: (value: unknown) => void
  }

  let { kind = "toggle-group", fieldset = false, disabled = false, onPress }: Props = $props()

  const items = [
    { value: "one", label: "One" },
    { value: "two", label: "Two" },
  ]
</script>

<fieldset disabled={fieldset}>
  {#if kind === "tabs"}
    <Tabs
      label="Group"
      items={items.map((item) => ({ ...item, disabled }))}
      value="one"
      onValueChange={onPress}
    />
  {:else if kind === "radio-group"}
    <RadioGroup label="Group" {items} value="one" {disabled} onValueChange={onPress} />
  {:else if kind === "checkbox"}
    <Checkbox label="One" {disabled} onCheckedChange={onPress} />
  {:else if kind === "toggle"}
    <Toggle label="One" {disabled} onPressedChange={onPress} />
  {:else}
    <ToggleGroup label="Group" {items} value="one" {disabled} onValueChange={onPress} />
  {/if}
</fieldset>
