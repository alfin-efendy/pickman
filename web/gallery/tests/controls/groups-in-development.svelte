<script lang="ts">
  // What an application can do wrong with a group, each once.
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Theme } from "@pickman/svelte/theme"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"
  import { Label } from "@pickman/svelte/label"
  import { Toggle } from "@pickman/svelte/toggle"

  const twice = [
    { value: "one", label: "One" },
    { value: "two", label: "Two" },
    { value: "one", label: "One again" },
  ]
  const items = twice.slice(0, 2)
</script>

<Theme>
  <ToggleGroup label="Twice" items={twice} value="one" />
  <RadioGroup label="Radios twice" items={twice} value="one" />
  <Tabs label="Tabs twice" items={twice} value="one" />
  <ToggleGroup label="Unknown" {items} value="three" />
  <ToggleGroup label="Several unknown" {items} multiple value={["one", "three"]} />
  <RadioGroup label="Radios unknown" {items} value="three" />
  <Tabs label="Tabs unknown" {items} value="three" />
  <ToggleGroup label="Icons" items={[{ value: "one", label: "Only an icon", labelHidden: true }]} />
  <Toggle label="Alone" labelHidden />
  <ToggleGroup {items} />
  <RadioGroup {items} />
  <!-- Nothing is wrong with these. -->
  <ToggleGroup label="Right" {items} value="two" />
  <Toggle label="With an icon" labelHidden icon="eye" />
  <Label text="By a Label" control="named" />
  <RadioGroup id="named" {items} />
</Theme>
