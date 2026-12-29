<script lang="ts">
  // A group whose entries an application sorts anew, or to which it adds one.
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Tabs } from "@pickman/svelte/tabs"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Props = { kind?: "toggle-group" | "tabs" | "radio-group" | "multiple"; order?: string }

  let { kind = "toggle-group", order = "abc" }: Props = $props()

  const items = $derived([...order].map((value) => ({ value, label: `Entry ${value}` })))
</script>

{#if kind === "tabs"}
  <Tabs label="Order" {items} value="b" />
{:else if kind === "radio-group"}
  <RadioGroup label="Order" {items} value="b" />
{:else if kind === "multiple"}
  <ToggleGroup label="Order" {items} multiple value={[]} />
{:else}
  <ToggleGroup label="Order" {items} value="b" />
{/if}
