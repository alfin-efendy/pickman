<script lang="ts">
  import { Item, ItemActions } from "@pickman/svelte/item"
  import { Switch } from "@pickman/svelte/switch"

  let reduced = $state(false)
</script>

<!-- example -->
<Item title="Reduce motion" description="Panels appear in place. Colours still fade.">
  <ItemActions>
    <Switch label="Reduce motion" bind:checked={reduced} />
  </ItemActions>
</Item>
<!-- end of example -->
