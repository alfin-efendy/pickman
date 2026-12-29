<script lang="ts">
  import { Checkbox } from "@pickman/svelte/checkbox"

  let mayRead = $state(true)
</script>

<!-- example -->
<Checkbox label="Read files" description="Only inside the project folder." bind:checked={mayRead} />
<!-- end of example -->
