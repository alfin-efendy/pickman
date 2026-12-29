<script lang="ts">
  // A Toggle Group or Tabs in a room of a width of its own.
  import { Tabs } from "@pickman/svelte/tabs"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  type Props = {
    kind?: "toggle-group" | "tabs"
    width?: number
    value?: string | null
    /** The options of the control itself. */
    own?: Record<string, unknown>
  }

  let { kind = "toggle-group", width = 260, value = "system", own = {} }: Props = $props()

  const items = [
    { value: "system", label: "Follow this device" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Always dark" },
    { value: "contrast", label: "High contrast" },
  ]
</script>

<div style:width="{width}px" data-part="other">
  {#if kind === "tabs"}
    <Tabs label="Theme" {items} {value} {...own} />
  {:else}
    <ToggleGroup label="Theme" {items} {value} {...own} />
  {/if}
</div>
