<script lang="ts">
  import { Icon, type IconName } from "@pickman/svelte/theme"

  import { iconPaths } from "../../../../svelte/src/tokens/icons"
  import Named from "../../named.svelte"
  import Tiles from "../../tiles.svelte"

  const names = Object.keys(iconPaths) as IconName[]
</script>

<Tiles items={names} least={5}>
  {#snippet tile(name)}
    <Named {name}><Icon {name} /></Named>
  {/snippet}
</Tiles>
