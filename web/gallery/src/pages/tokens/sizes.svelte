<script lang="ts">
  import Named from "../../named.svelte"
  import Tiles from "../../tiles.svelte"
  import { shortName, tokensOf } from "../../token-names"

  const durations = tokensOf("motion-duration")
  const longest = Math.max(...durations.map(({ value }) => parseFloat(value)))
</script>

<div class="groups">
  <Tiles items={tokensOf("space")} least={4}>
    {#snippet tile({ name })}
      <Named name={shortName(name)} token={name}>
        <div class="bar" style:width="var({name})"></div>
      </Named>
    {/snippet}
  </Tiles>
  <Tiles items={tokensOf("radius")} least={7}>
    {#snippet tile({ name, value })}
      <Named name={shortName(name)} {value} token={name}>
        <div class="box high" style:border-radius="var({name})"></div>
      </Named>
    {/snippet}
  </Tiles>
  <Tiles items={tokensOf("control")} least={8}>
    {#snippet tile({ name, value })}
      <Named name={shortName(name)} {value} token={name}>
        <div class="box round" style:height="var({name})"></div>
      </Named>
    {/snippet}
  </Tiles>
  <Tiles items={[...tokensOf("opacity"), ...tokensOf("breakpoint"), ...durations]} least={9}>
    {#snippet tile({ name, value })}
      <Named name={shortName(name)} {value} token={name}>
        {#if name.startsWith("--pm-opacity-")}
          <div class="bar" style:opacity="var({name})"></div>
        {:else if name.startsWith("--pm-motion-")}
          <!-- As long as it lasts, beside the longest one. -->
          <div class="bar" style:width="{(parseFloat(value) / longest) * 100}%"></div>
        {:else}
          <!-- A width of the window has no size to show here. -->
          <div class="nothing"></div>
        {/if}
      </Named>
    {/snippet}
  </Tiles>
</div>

<style>
  .groups > :global(* + *) {
    margin-top: var(--pm-space-s24);
  }

  .bar,
  .nothing {
    height: var(--pm-space-s24);
  }

  .bar {
    background: var(--pm-color-foreground);
  }

  .box {
    box-sizing: border-box;
    border: 1px solid var(--pm-color-border-strong);
    background: var(--pm-color-card);
  }

  .high {
    height: var(--pm-control-pointer-lg);
  }

  .round {
    border-radius: var(--pm-radius-full);
  }
</style>
