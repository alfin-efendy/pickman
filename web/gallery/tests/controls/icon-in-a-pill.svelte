<script lang="ts">
  // Icons of the application in a row with a pill: a component with an id of its own, and a drawing with a fixed
  // id and with something in it that is pressed.
  import { Tabs } from "@pickman/svelte/tabs"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  import OwnDrawing from "./own-drawing.svelte"

  type Props = { kind?: "toggle-group" | "multiple" | "tabs"; value?: string }

  let { kind = "toggle-group", value = "one" }: Props = $props()

  const items = $derived([
    { value: "one", label: "One", icon: drawn },
    { value: "two", label: "Two", icon: component },
    { value: "three", label: "Three", icon: component },
  ])
</script>

{#snippet drawn()}
  <svg id="mine" viewBox="0 0 16 16" role="img" aria-label="Mine">
    <defs><linearGradient id="shade"><stop stop-color="red" /></linearGradient></defs>
    <a href="#there" aria-label="There" tabindex="0" style="pointer-events: auto">
      <rect width="16" height="16" fill="url(#shade)" />
    </a>
  </svg>
{/snippet}
{#snippet component()}<OwnDrawing />{/snippet}

{#if kind === "tabs"}
  <Tabs label="Drawn" {items} {value} />
{:else if kind === "multiple"}
  <ToggleGroup label="Drawn" {items} multiple value={[value]} />
{:else}
  <ToggleGroup label="Drawn" {items} {value} />
{/if}
