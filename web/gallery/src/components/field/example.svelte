<script lang="ts">
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"

  let name = $state("Alfina")
</script>

<!-- example -->
<Field label="Name" description="Shown to the agent and in shared sessions.">
  <Input bind:value={name} />
</Field>
<!-- end of example -->
