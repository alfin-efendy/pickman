<script lang="ts">
  // A group of any kind between two buttons of the application, with the entries that a test gives.
  import { untrack } from "svelte"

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

  const NUMBERS = [..."abcdef"].map((value) => ({ value, label: `Number ${value}` }))

  let {
    kind = "toggle-group",
    items = NUMBERS,
    value = "a",
    width = 680,
    own = {},
    onPress,
  }: Props = $props()

  /** The same list until a test gives another one. */
  const entries = $derived(items)
  const withPanels = $derived(entries.map((item) => ({ ...item, content: inside })))

  /** What the application holds: what it was given last, or what the user has chosen since. */
  const given = $derived(value)
  let now = $state.raw(untrack(() => given))
  $effect.pre(() => void (now = given))
  function change(chosen: string | string[]) {
    now = chosen
    onPress?.(chosen)
  }

  const one = $derived(now as string | null)
  const several = $derived([now ?? []].flat())
</script>

{#snippet inside()}Nothing to focus.{/snippet}

<!-- Safari passes by a button on Tab, unless it has a tabindex. -->
<button data-part="reset" tabindex="0">Before</button>
<div style:width="{width}px" data-part="other">
  {#if kind === "tabs" || kind === "line"}
    <Tabs
      label="Group"
      items={withPanels}
      value={one}
      variant={kind === "line" ? "line" : "pill"}
      onValueChange={change}
      {...own}
    />
  {:else if kind === "radio-group"}
    <RadioGroup label="Group" items={entries} value={one} onValueChange={change} {...own} />
  {:else if kind === "multiple"}
    <ToggleGroup label="Group" items={entries} multiple value={several} onValueChange={change} {...own} />
  {:else}
    <ToggleGroup label="Group" items={entries} value={one} onValueChange={change} {...own} />
  {/if}
</div>
<button data-part="after" tabindex="0">After</button>
