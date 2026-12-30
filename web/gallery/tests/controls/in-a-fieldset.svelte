<script lang="ts">
  // A control in a fieldset, which HTML can disable with all that stands in it.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Input } from "@pickman/svelte/input"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Props = {
    kind?:
      | "toggle-group"
      | "tabs"
      | "radio-group"
      | "checkbox"
      | "toggle"
      | "button"
      | "link"
      | "switch"
      | "input"
      | "textarea"
    fieldset?: boolean
    /** It stands in the legend, which a disabled fieldset leaves alone. */
    isInLegend?: boolean
    /** The control itself is disabled. Of Tabs, every tab is. */
    disabled?: boolean
    /** What an application says of the order of Tab, for a Button. */
    tabindex?: number
    onPress?: (value: unknown) => void
  }

  let {
    kind = "toggle-group",
    fieldset = false,
    isInLegend = false,
    disabled = false,
    tabindex,
    onPress,
  }: Props = $props()

  const items = [
    { value: "one", label: "One" },
    { value: "two", label: "Two" },
  ]
</script>

{#snippet control()}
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
  {:else if kind === "button" || kind === "link"}
    <Button
      label="One"
      href={kind === "link" ? "#one" : undefined}
      {disabled}
      {...tabindex === undefined ? {} : { tabindex }}
      onPress={() => onPress?.("pressed")}
    />
  {:else if kind === "input"}
    <Input label="One" value="Text" {disabled} />
  {:else if kind === "textarea"}
    <Textarea label="One" value="Text" {disabled} />
  {:else if kind === "switch"}
    <Switch label="One" {disabled} onCheckedChange={onPress} />
  {:else}
    <ToggleGroup label="Group" {items} value="one" {disabled} onValueChange={onPress} />
  {/if}
{/snippet}

<fieldset disabled={fieldset}>
  {#if isInLegend}<legend>{@render control()}</legend>{:else}{@render control()}{/if}
</fieldset>
