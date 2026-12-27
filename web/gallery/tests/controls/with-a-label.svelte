<script lang="ts">
  // The visible name of a Switch, in the two ways in which HTML ties them together.
  import { Switch } from "@pickman/svelte/switch"

  let { onPress }: { onPress?: (value: boolean) => void } = $props()
</script>

<label for="motion" data-part="label">Reduce motion</label>
<Switch id="motion" label="Reduce motion" onCheckedChange={onPress} />
<label data-part="other">
  Sound
  <Switch data-part="reset" label="Sound" onCheckedChange={onPress} />
</label>
