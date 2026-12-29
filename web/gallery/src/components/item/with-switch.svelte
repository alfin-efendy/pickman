<script lang="ts">
  import { Item, ItemActions, type ItemOptions } from "@pickman/svelte/item"
  import { Switch } from "@pickman/svelte/switch"

  let options: ItemOptions = $props()

  let checked = $state(false)
</script>

<Item {...options}>
  <ItemActions>
    <div data-use="setting"><Switch label={options.title} bind:checked /></div>
  </ItemActions>
</Item>

<style>
  [data-use] {
    display: flex;
  }
</style>
