<script lang="ts">
  import { Checkbox } from "@pickman/svelte/checkbox"

  let accepted = $state(false)
</script>

<!-- example -->
<Checkbox label="Accept terms" bind:checked={accepted} />
<!-- end of example -->
