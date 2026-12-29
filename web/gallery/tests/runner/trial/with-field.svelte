<script lang="ts">
  // The trial, and beside it another component that this fixture calls `field`.
  import type { ComponentProps } from "svelte"

  import Trial from "./trial.svelte"

  type Props = ComponentProps<typeof Trial> & { field?: string }

  let { field = "", checked = $bindable(), text = $bindable(), ...rest }: Props = $props()
</script>

<Trial bind:checked bind:text {...rest} />
<div data-use="field"><Trial build={field} /></div>
