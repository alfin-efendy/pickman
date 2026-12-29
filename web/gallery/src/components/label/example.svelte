<script lang="ts">
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Label } from "@pickman/svelte/label"

  let accepted = $state(false)
</script>

<!-- example -->
<Label text="Accept terms" control="terms-checkbox" />
<Checkbox id="terms-checkbox" label="Accept terms" labelHidden bind:checked={accepted} />
<!-- end of example -->
