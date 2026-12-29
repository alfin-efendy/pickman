<script lang="ts">
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  let value = $state<string | null>("system")
</script>

<!-- example -->
<ToggleGroup
  label="Theme"
  items={[
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
  ]}
  bind:value
/>
<!-- end of example -->
