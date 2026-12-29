<script lang="ts">
  import { Tabs } from "@pickman/svelte/tabs"

  let value = $state<string | null>("general")
</script>

<!-- example -->
<Tabs
  label="Settings"
  items={[
    { value: "general", label: "General", content: generalPanel },
    { value: "model", label: "Model", content: modelPanel },
    { value: "keys", label: "Keys", content: keysPanel },
  ]}
  bind:value
/>
<!-- end of example -->

{#snippet generalPanel()}
  <p>General settings go here.</p>
{/snippet}

{#snippet modelPanel()}
  <p>Model settings go here.</p>
{/snippet}

{#snippet keysPanel()}
  <p>Key settings go here.</p>
{/snippet}
