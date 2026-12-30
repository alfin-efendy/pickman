<script lang="ts">
  import { Field, type FieldOptions } from "@pickman/svelte/field"
  import { RadioGroup } from "@pickman/svelte/radio-group"

  let options: Omit<FieldOptions, "children"> = $props()

  let value = $state<string | null>("project")
</script>

<Field {...options}>
  <div data-use="group">
    <RadioGroup
      items={[
        {
          value: "project",
          label: "This project",
          description: "Only in D:\\work\\harbour-api.",
        },
        {
          value: "everywhere",
          label: "Everywhere",
          description: "In every project on this device.",
        },
      ]}
      bind:value
    />
  </div>
</Field>

<style>
  [data-use] {
    display: flex;
  }
</style>
