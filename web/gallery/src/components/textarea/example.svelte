<script lang="ts">
  import { Textarea } from "@pickman/svelte/textarea"

  let instructions = $state(
    "Answer in Indonesian. Say what you will change before you change it, and run the tests afterwards.",
  )
</script>

<!-- example -->
<Textarea label="Instructions for every session" bind:value={instructions} />
<!-- end of example -->
