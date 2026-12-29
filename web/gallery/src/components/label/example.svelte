<script lang="ts">
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Label } from "@pickman/svelte/label"

  let accepted = $state(false)
</script>

<div>
  <!-- example -->
  <Label text="Accept terms" control="terms" />
  <Checkbox id="terms" label="Accept terms" labelHidden bind:checked={accepted} />
  <!-- end of example -->
</div>

<style>
  div {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: var(--pm-space-s6);
  }
</style>
