<script lang="ts">
  // The frame of a text field in rooms that set a limit to it, and in some that set none.
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { Textarea } from "@pickman/svelte/textarea"

  /** Another number for `which` mounts them anew. */
  let { kind = "input", which = 1 }: { kind?: "input" | "textarea"; which?: number } = $props()
</script>

{#snippet field(id: string)}
  {#key which}
    {#if kind === "input"}
      <Input {id} label={id} />
    {:else}
      <Textarea {id} label={id} />
    {/if}
  {/key}
{/snippet}

<div style:width="500px">{@render field("wide")}</div>
<div style:width="120px">{@render field("narrow")}</div>
<div style:display="inline-block">{@render field("inline-block")}</div>
<div style:width="max-content">{@render field("max-content")}</div>
<div style:display="flex" style:width="400px">
  {@render field("beside")}
  <Button id="button" label="Save" />
</div>
<div style:display="flex" style:width="150px">{@render field("in-a-row")}</div>
<div style:display="grid" style:width="150px">{@render field("in-a-grid")}</div>
<div style:display="flex" style:height="200px" style:width="400px">{@render field("stretched")}</div>
