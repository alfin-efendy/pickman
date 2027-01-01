<script lang="ts">
  import { Input } from "@pickman/svelte/input"
  import { Label, type LabelOptions } from "@pickman/svelte/label"

  let options: LabelOptions = $props()

  const id = $props.id()
  let value = $state("")
</script>

<div class="column">
  <Label {...options} control={id} />
  <div data-use="input">
    <Input {id} label={options.text} disabled={options.disabled} bind:value />
  </div>
</div>

<style>
  .column {
    display: flex;
    flex-direction: column;
    gap: var(--pm-space-s6);
  }
</style>
