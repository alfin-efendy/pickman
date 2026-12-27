<script lang="ts">
  // The visible name of a Switch, as HTML ties the two together.
  import { Switch } from "@pickman/svelte/switch"

  let { onPress }: { onPress?: (value: boolean) => void } = $props()
</script>

<label for="motion" data-part="label">Reduce motion</label>
<Switch id="motion" label="Reduce motion" onCheckedChange={onPress} />
