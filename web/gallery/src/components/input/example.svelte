<script lang="ts">
  import { Input } from "@pickman/svelte/input"

  let name = $state("Alfina")
</script>

<!-- example -->
<Input label="Name" bind:value={name} />
<!-- end of example -->
