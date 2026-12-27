<script lang="ts">
  import { Switch } from "@pickman/svelte/switch"

  let reduce = $state(true)
</script>

<!-- example -->
<Switch label="Reduce motion" bind:checked={reduce} />
<!-- end of example -->
