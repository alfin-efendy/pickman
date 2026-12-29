<script lang="ts">
  import { Toggle } from "@pickman/svelte/toggle"

  let pressed = $state(false)
</script>

<!-- example -->
<Toggle label="Bold" icon="pencil" bind:pressed />
<!-- end of example -->
