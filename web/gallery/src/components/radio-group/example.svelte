<script lang="ts">
  import { RadioGroup } from "@pickman/svelte/radio-group"

  let where = $state<string | null>("project")
</script>

<!-- example -->
<RadioGroup
  label="Where"
  items={[
    { value: "project", label: "This project", description: "Only in D:\\work\\harbour-api." },
    { value: "everywhere", label: "Everywhere", description: "In every project on this device." },
  ]}
  bind:value={where}
/>
<!-- end of example -->
