<script lang="ts" generics="Item">
  // Tiles of one width beside each other, as many as there is room for.
  import type { Snippet } from "svelte"

  type Props = {
    items: readonly Item[]
    /** The least width of a tile, in rem, because a tile holds a name. */
    least: number
    tile: Snippet<[Item]>
  }

  let { items, least, tile }: Props = $props()
</script>

<ul style:--least="{least}rem">
  {#each items as item (item)}
    <li>{@render tile(item)}</li>
  {/each}
</ul>

<style>
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--least)), 1fr));
    gap: var(--pm-space-s12);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    min-width: 0;
  }
</style>
