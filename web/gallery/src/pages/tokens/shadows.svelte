<script lang="ts">
  import { textStyle } from "../../text-style"
  import Tiles from "../../tiles.svelte"
  import { shortName, tokensOf } from "../../token-names"
</script>

<div class="room">
  <Tiles items={tokensOf("shadow")} least={13}>
    {#snippet tile({ name, value })}
      <div class="panel" data-token={name} style:box-shadow="var({name})">
        <div style={textStyle("label")}>{shortName(name)}</div>
        <div class="value" style={textStyle("caption")}>{value}</div>
      </div>
    {/snippet}
  </Tiles>
</div>

<style>
  /* Room for the larger one, which reaches far below its panel. */
  .room {
    padding-bottom: var(--pm-space-s32);
  }

  .panel {
    box-sizing: border-box;
    min-height: calc(3 * var(--pm-space-s32));
    padding: var(--pm-space-s16);
    border: 1px solid var(--pm-color-border);
    border-radius: var(--pm-radius-panel);
    background: var(--pm-color-background);
  }

  .value {
    color: var(--pm-color-muted-foreground);
  }
</style>
