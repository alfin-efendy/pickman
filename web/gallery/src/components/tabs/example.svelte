<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Tabs } from "@pickman/svelte/tabs"

  let value = $state<string | null>("general")
</script>

<!-- example -->
{#snippet general()}Shown to the agent and in shared sessions.{/snippet}
{#snippet model()}<Button label="Replace" variant="outline" size="sm" />{/snippet}
{#snippet permissions()}These run without asking.{/snippet}

<Tabs
  label="Settings"
  items={[
    { value: "general", label: "General", content: general },
    { value: "model", label: "Model", content: model },
    { value: "permissions", label: "Permissions", content: permissions },
  ]}
  bind:value
/>
<!-- end of example -->
