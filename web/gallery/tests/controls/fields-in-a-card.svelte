<script lang="ts">
  // One Field on the page, and the same one twice in a Card, where the application stacks them.
  import { Card } from "@pickman/svelte/card"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
</script>

{#snippet field()}
  <Field label="Name" description="Shown to the agent and in shared sessions." error="Enter a name.">
    <Input value="Alfina" />
  </Field>
{/snippet}

<div class="alone">{@render field()}</div>
<div class="around">
  <Card title="Profile">
    <div class="stack">
      {@render field()}
      {@render field()}
    </div>
  </Card>
</div>

<style>
  /* As wide as the room in the Card, which has a padding of 24. */
  .alone {
    width: 320px;
  }

  .around {
    width: 368px;
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--pm-space-s20);
  }
</style>
