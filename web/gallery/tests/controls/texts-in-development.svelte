<script lang="ts">
  // Text fields that nothing names, or all the ways to name one.
  import { Input } from "@pickman/svelte/input"
  import { Label } from "@pickman/svelte/label"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Theme } from "@pickman/svelte/theme"

  import InAField from "./in-a-field.svelte"

  let { isNamed }: { isNamed: boolean } = $props()
</script>

<Theme>
  {#if isNamed}
    <Input label="By its label" />
    <Label text="By a Label" control="by-a-label" />
    <Input id="by-a-label" />
    <label for="by-html">By HTML</label>
    <Textarea id="by-html" />
    <InAField control="textarea" />
  {:else}
    <Input placeholder="No name" />
    <Textarea placeholder="No name" />
  {/if}
</Theme>
