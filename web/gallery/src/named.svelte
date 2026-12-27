<script lang="ts">
  // What a tile shows, with its name below and what stands behind that name.
  import type { Snippet } from "svelte"

  import { textStyle } from "./text-style"

  type Props = {
    name: string
    value?: string
    /** The token that is shown, for the tests of the page. */
    token?: string
    children: Snippet
  }

  let { name, value, token, children }: Props = $props()
</script>

<div class="named" data-token={token}>
  <div class="shown">{@render children()}</div>
  <div style={textStyle("caption")}>{name}</div>
  {#if value}
    <div class="value" style={textStyle("caption")}>{value}</div>
  {/if}
</div>

<style>
  .named {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--pm-space-s2);
    overflow-wrap: anywhere;
  }

  .shown {
    padding-bottom: var(--pm-space-s4);
  }

  .value {
    color: var(--pm-color-muted-foreground);
  }
</style>
