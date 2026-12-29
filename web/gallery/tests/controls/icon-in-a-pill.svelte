<script lang="ts">
  // An icon of the application in a row with a pill: with an id, and with something in it that is pressed.
  import { Tabs } from "@pickman/svelte/tabs"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  let { kind = "toggle-group" }: { kind?: "toggle-group" | "tabs" } = $props()

  const items = $derived([
    { value: "one", label: "One", icon: drawn },
    { value: "two", label: "Two" },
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

{#if kind === "tabs"}
  <Tabs label="Drawn" {items} value="one" />
{:else}
  <ToggleGroup label="Drawn" {items} value="one" />
{/if}
