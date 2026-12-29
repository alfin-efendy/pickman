<script lang="ts">
  // An Item in a Card, each with contents of its own that come and go.
  import { Card, CardAction, CardFooter } from "@pickman/svelte/card"
  import { Item, ItemActions, ItemMedia } from "@pickman/svelte/item"

  type Props = { action?: boolean; footer?: boolean; title?: string; isOther?: boolean }

  let { action = true, footer = true, title, isOther = false }: Props = $props()
</script>

<Card {title}>
  {#if isOther}
    <CardAction><b>Other</b></CardAction>
  {:else if action}
    <CardAction><b>Action</b></CardAction>
  {/if}
  <Item title="Inside">
    <ItemMedia><i>Media</i></ItemMedia>
    <ItemActions><i>Actions</i><i>Others</i></ItemActions>
  </Item>
  {#if footer}<CardFooter><b>Footer</b></CardFooter>{/if}
</Card>
