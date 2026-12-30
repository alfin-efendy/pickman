<script lang="ts">
  // An area with what it holds in its middle, and with a Button "Outside" in its upper corner if asked for.
  import { Button } from "@pickman/svelte/button"
  import type { Snippet } from "svelte"

  type Props = { height: number; outside?: boolean; children: Snippet }

  let { height, outside = false, children }: Props = $props()
</script>

<div class="area" style:height="{height}px">
  {#if outside}
    <div class="corner" data-use="outside"><Button label="Outside" variant="ghost" size="sm" /></div>
  {/if}
  {@render children()}
</div>

<style>
  .area {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .corner {
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    display: flex;
  }
</style>
