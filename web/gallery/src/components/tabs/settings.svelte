<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Tabs, type TabsOptions } from "@pickman/svelte/tabs"
  import type { Snippet } from "svelte"

  import { textStyle } from "../../text-style"

  let { items, value = $bindable(), ...options }: TabsOptions = $props()

  const panels: { [value: string]: Snippet } = { general, model }
</script>

{#snippet text(words: string)}
  <p style={textStyle("body")}>{words}</p>
{/snippet}

{#snippet general()}
  {@render text("Shown to the agent and in shared sessions.")}
{/snippet}

{#snippet model()}
  <div data-use="replace"><Button label="Replace" variant="outline" size="sm" /></div>
{/snippet}

{#snippet other()}
  {@render text("These run without asking.")}
{/snippet}

<Tabs
  {...options}
  items={items.map((item) => ({ ...item, content: panels[item.value] ?? other }))}
  bind:value
/>

<style>
  p {
    margin: 0;
    color: var(--pm-color-foreground);
  }

  [data-use] {
    display: flex;
  }
</style>
