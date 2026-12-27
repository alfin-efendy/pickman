<script lang="ts">
  // A box of 12 with a press area of 24. No component of the kit is so small on the web, but one may be.
  import { pressable } from "../../../svelte/src/shared/press.svelte"

  let { onPress }: { onPress?: () => void } = $props()

  const press = pressable({ onPress: () => onPress?.() })
</script>

<button type="button" data-part="control" aria-label="Small" {...press.control}></button>

<style>
  button {
    flex: none;
    width: 12px;
    height: 12px;
    padding: 0;
    border: 0;
    --pm-press-area: 24px;
  }
</style>
