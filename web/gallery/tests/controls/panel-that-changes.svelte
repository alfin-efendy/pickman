<script lang="ts">
  // Tabs whose panel holds a text or a Button, as the application says.
  import { Button } from "@pickman/svelte/button"
  import { Tabs } from "@pickman/svelte/tabs"

  let { button = false }: { button?: boolean } = $props()
</script>

{#snippet inside()}
  {#if button}<Button label="Replace" data-part="other" />{:else}Nothing yet.{/if}
{/snippet}

<Tabs label="Settings" items={[{ value: "one", label: "One", content: inside }]} />
