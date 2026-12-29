<script lang="ts">
  // Controls that a server renders, and that the scripts of the page take over later.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Tabs } from "@pickman/svelte/tabs"
  import { Theme } from "@pickman/svelte/theme"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  const items = [
    { value: "one", label: "One" },
    { value: "two", label: "Two" },
  ]
</script>

{#snippet inside()}Inside{/snippet}

<Theme>
  <p><Button id="button" label="Save changes" /></p>
  <p><Button id="link" label="Help" href="#help" /></p>
  <p><Switch id="switch" label="Reduce motion" /></p>
  <div id="toggle-group"><ToggleGroup label="Theme" {items} value="two" /></div>
  <div id="tabs"><Tabs label="Settings" items={items.map((item) => ({ ...item, content: inside }))} /></div>
  <div id="line"><Tabs label="Lines" {items} value="two" variant="line" /></div>
  <div id="checkbox"><Checkbox label="Read files" checked /></div>
  <div id="radio-group"><RadioGroup label="Where" {items} value="two" /></div>
</Theme>
