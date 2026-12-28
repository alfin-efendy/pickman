<script lang="ts">
  import type { SVGAttributes } from "svelte/elements"

  import { iconGrid, iconLine, iconPaths, type IconName } from "../tokens/icons"

  let {
    name,
    width = iconGrid,
    height = iconGrid,
    ...rest
  }: { name: IconName } & Omit<SVGAttributes<SVGSVGElement>, "name" | "children"> = $props()

  /** A number is the size at a text size of 100%, and grows with the text. "16px" stays as it is. */
  const inRem = (side: number | string | null) =>
    side === null || side === "" || Number.isNaN(Number(side)) ? side : `${Number(side) / 16}rem`
</script>

<!-- What an icon means is said by the label of its control, so a screen reader passes over it. -->
<svg
  width={inRem(width)}
  height={inRem(height)}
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
