<script lang="ts">
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Label } from "@pickman/svelte/label"
  import type { LabelOptions } from "@pickman/svelte/label"

  let { text, control: _control, disabled }: LabelOptions = $props()

  let checked = $state(false)
</script>

<div>
  <Label {text} control="label-checkbox" {disabled} />
  <div data-use="checkbox">
    <Checkbox id="label-checkbox" label={text} labelHidden bind:checked />
  </div>
</div>
