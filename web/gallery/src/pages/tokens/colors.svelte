<script lang="ts">
  import Named from "../../named.svelte"
  import { textStyle } from "../../text-style"
  import Tiles from "../../tiles.svelte"
  import { colorTokens, shortName } from "../../token-names"

  const familyOf = (token: string) => /-(primary|destructive|success|warning)-/.exec(token)?.[1] ?? ""

  /** The colours without a family first, then the eight of each family. */
  const groups = Object.values(Object.groupBy(colorTokens, familyOf)) as string[][]

  /** A colour is shown as what it is used for: a line, a text or a fill. */
  function styleOf(token: string): string {
    const color = `var(${token})`
    if (token.endsWith("-ring")) return `border: 2px solid ${color}`
    if (/-(border|border-strong|outline)$/.test(token)) return `border-color: ${color}`
    if (token.endsWith("-text")) return `color: ${color}`
    if (token.endsWith("-on")) return `color: ${color}; background: var(--pm-color-${familyOf(token)}-fill)`
    return `background: ${color}`
  }
</script>

<div class="groups">
  {#each groups as group (group[0])}
    <Tiles items={group} least={9}>
      {#snippet tile(token)}
        <Named name={shortName(token)} {token}>
          <div class="swatch" style="{textStyle('label')}; {styleOf(token)}">
            {#if /-(text|on)$/.test(token)}<span aria-hidden="true">Aa</span>{/if}
          </div>
        </Named>
      {/snippet}
    </Tiles>
  {/each}
</div>

<style>
  .groups > :global(* + *) {
    margin-top: var(--pm-space-s24);
  }

  .swatch {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    min-height: var(--pm-control-pointer-lg);
    border: 1px solid var(--pm-color-border);
    border-radius: var(--pm-radius-row);
  }
</style>
