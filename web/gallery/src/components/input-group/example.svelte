<script lang="ts">
  import { Input } from "@pickman/svelte/input"
  import { InputGroup } from "@pickman/svelte/input-group"

  let limit = $state("25.00")
</script>

<!-- example -->
<InputGroup start="$" end="per day">
  <Input label="Daily limit" kind="decimal" bind:value={limit} />
</InputGroup>
<!-- end of example -->
