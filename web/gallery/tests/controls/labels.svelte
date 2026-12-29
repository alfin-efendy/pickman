<script lang="ts">
  // A Label for each kind of control. Its text is another one than the label of the control.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Label } from "@pickman/svelte/label"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Props = {
    kind?: "switch" | "checkbox" | "radio-group" | "toggle-group" | "tabs" | "toggle" | "button"
    /** Whether the Label is there, before its control on the page. */
    isNamed?: boolean
    /** One more behind it. */
    isNamedAgain?: boolean
    /** Whether the control is there. */
    isThere?: boolean
    /** The Label is disabled. */
    isOff?: boolean
    onPress?: (value: unknown) => void
    /** The options of the control itself. */
    own?: Record<string, unknown>
  }

  let {
    kind = "switch",
    isNamed = true,
    isNamedAgain = false,
    isThere = true,
    isOff = false,
    onPress,
    own = {},
  }: Props = $props()

  const items = [
    { value: "quick", label: "Quick" },
    { value: "balanced", label: "Balanced" },
    { value: "deep", label: "Deep" },
  ]
  const id = "it"
</script>

{#if isNamed}<Label text="Named by the Label" control={id} disabled={isOff} data-part="other" />{/if}
{#if !isThere}
  Nothing yet.
{:else if kind === "switch"}
  <Switch {id} label="Its own label" onCheckedChange={onPress} {...own} />
{:else if kind === "checkbox"}
  <Checkbox {id} label="Its own label" onCheckedChange={onPress} {...own} />
{:else if kind === "toggle"}
  <Toggle {id} label="Its own label" onPressedChange={onPress} {...own} />
{:else if kind === "button"}
  <Button {id} label="Its own label" onPress={() => onPress?.("pressed")} {...own} />
{:else if kind === "radio-group"}
  <RadioGroup {id} label="Its own label" {items} value="balanced" onValueChange={onPress} {...own} />
{:else if kind === "tabs"}
  <Tabs {id} label="Its own label" {items} value="balanced" onValueChange={onPress} {...own} />
{:else}
  <ToggleGroup {id} label="Its own label" {items} value="balanced" onValueChange={onPress} {...own} />
{/if}
{#if isNamedAgain}<Label text="Named once more" control={id} />{/if}
