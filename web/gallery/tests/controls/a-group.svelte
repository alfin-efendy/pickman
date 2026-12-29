<script lang="ts">
  // A group of any kind between two buttons of the application, with the entries that a test gives.
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Tabs } from "@pickman/svelte/tabs"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Item = { value: string; label: string; disabled?: boolean }
  type Props = {
    kind?: "toggle-group" | "multiple" | "tabs" | "line" | "radio-group"
    items?: Item[]
    value?: string | string[] | null
    /** The room of the group, in px. */
    width?: number
    /** The options of the control itself. */
    own?: Record<string, unknown>
    onPress?: (value: unknown) => void
  }

  let {
    kind = "toggle-group",
    items = [..."abcdef"].map((value) => ({ value, label: `Number ${value}` })),
    value = "a",
    width = 680,
    own = {},
    onPress,
  }: Props = $props()

  const one = $derived(value as string | null)
  const several = $derived([value ?? []].flat())
</script>

{#snippet inside()}Nothing to focus.{/snippet}

<button data-part="reset">Before</button>
<div style:width="{width}px" data-part="other">
  {#if kind === "tabs" || kind === "line"}
    <Tabs
      label="Group"
      items={items.map((item) => ({ ...item, content: inside }))}
      value={one}
      variant={kind === "line" ? "line" : "pill"}
      onValueChange={onPress}
      {...own}
    />
  {:else if kind === "radio-group"}
    <RadioGroup label="Group" {items} value={one} onValueChange={onPress} {...own} />
  {:else if kind === "multiple"}
    <ToggleGroup label="Group" {items} multiple value={several} onValueChange={onPress} {...own} />
  {:else}
    <ToggleGroup label="Group" {items} value={one} onValueChange={onPress} {...own} />
  {/if}
</div>
<button data-part="after">After</button>
