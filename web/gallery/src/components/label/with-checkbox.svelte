<script lang="ts">
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Label, type LabelOptions } from "@pickman/svelte/label"

  let options: LabelOptions = $props()

  const id = $props.id()
  let checked = $state(false)
</script>

<div class="column">
  <Label {...options} control={id} />
  <div data-use="checkbox">
    <Checkbox {id} label={options.text} labelHidden disabled={options.disabled} bind:checked />
  </div>
</div>

<style>
  .column {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: var(--pm-space-s6);
  }

  [data-use] {
    display: flex;
  }
</style>
