<script lang="ts">
  import { RadioGroup } from "@pickman/svelte/radio-group"

  let speed = $state<string | null>("balanced")
</script>

<!-- example -->
<RadioGroup
  label="Speed"
  items={[
    { value: "quick", label: "Quick" },
    { value: "balanced", label: "Balanced" },
    { value: "thorough", label: "Thorough" },
  ]}
  bind:value={speed}
/>
<!-- end of example -->
