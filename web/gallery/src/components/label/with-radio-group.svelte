<script lang="ts">
  import { Label, type LabelOptions } from "@pickman/svelte/label"
  import { RadioGroup } from "@pickman/svelte/radio-group"

  let options: LabelOptions = $props()

  const id = $props.id()
  let value = $state<string | null>("balanced")
</script>

<div class="column">
  <Label {...options} control={id} />
  <div data-use="group">
    <RadioGroup
      {id}
      label={options.text}
      items={[
        { value: "quick", label: "Quick" },
        { value: "balanced", label: "Balanced" },
        { value: "deep", label: "Deep" },
      ]}
      disabled={options.disabled}
      bind:value
    />
  </div>
</div>

<style>
  .column {
    display: flex;
    flex-direction: column;
    align-items: start;
    gap: var(--pm-space-s12);
  }

  [data-use] {
    display: flex;
  }
</style>
