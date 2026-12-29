<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Item, ItemActions, ItemMedia, type ItemOptions } from "@pickman/svelte/item"
  import { Icon } from "@pickman/svelte/theme"

  let options: ItemOptions = $props()
</script>

<Item {...options}>
  <ItemMedia><Icon name="search" color="var(--pm-color-muted-foreground)" /></ItemMedia>
  <ItemActions>
    <div data-use="change"><Button label="Change" variant="outline" size="sm" /></div>
  </ItemActions>
</Item>

<style>
  [data-use] {
    display: flex;
  }
</style>
