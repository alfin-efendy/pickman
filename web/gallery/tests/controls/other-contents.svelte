<script lang="ts">
  // A Card and an Item to whose contents an application gives another snippet while they stay on the page.
  import { Card, CardAction, CardFooter } from "@pickman/svelte/card"
  import { Item, ItemActions, ItemMedia } from "@pickman/svelte/item"

  let { isOther = false, count = 1 }: { isOther?: boolean; count?: number } = $props()

  const children = $derived(isOther ? b : a)
</script>

{#snippet a()}A{count}{/snippet}
{#snippet b()}B{count}{/snippet}

<Card title="Card">
  <CardAction {children} />
  <Item title="Item">
    <ItemMedia {children} />
    <ItemActions {children} />
  </Item>
  <CardFooter {children} />
</Card>
