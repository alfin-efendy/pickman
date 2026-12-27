<script lang="ts">
  import type { SVGAttributes } from "svelte/elements"

  import { iconGrid, iconLine, iconPaths, type IconName } from "../tokens/icons"

  let { name, ...rest }: { name: IconName } & Omit<SVGAttributes<SVGSVGElement>, "name" | "children"> =
    $props()
</script>

<!-- What an icon means is said by the label of its control, so a screen reader passes over it. -->
<svg
  width={iconGrid}
  height={iconGrid}
  viewBox="0 0 {iconGrid} {iconGrid}"
  fill="none"
  stroke="currentColor"
  stroke-width={iconLine}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  {...rest}
>
  {#each iconPaths[name] as d (d)}
    <path {d} />
  {/each}
</svg>
