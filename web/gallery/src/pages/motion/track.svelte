<script lang="ts">
  // A dot on its way between the two ends of a line.
  import { textStyle } from "../../text-style"
  import { shortName } from "../../token-names"

  type Props = {
    token: string
    numbers: string
    /** From 0 to 1. A spring may pass both. */
    place: number
  }

  let { token, numbers, place }: Props = $props()
</script>

<div class="track" data-token={token}>
  <div style={textStyle("label")}>{shortName(token)}</div>
  <div class="numbers" style={textStyle("caption")}>{numbers}</div>
  <div class="line">
    <div class="way" style:transform="translateX({place * 100}%)"><div class="dot"></div></div>
  </div>
</div>

<style>
  .track {
    --dot: var(--pm-space-s24);
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--pm-space-s2);
    overflow-wrap: anywhere;
  }

  .numbers {
    color: var(--pm-color-muted-foreground);
  }

  .line {
    margin-top: var(--pm-space-s4);
    padding: var(--pm-space-s4);
    border: 1px solid var(--pm-color-border);
    border-radius: var(--pm-radius-full);
    background: var(--pm-color-card);
  }

  /* As wide as the way of the dot, so that the whole of it brings the dot to the other end. */
  .way {
    width: calc(100% - var(--dot));
  }

  .dot {
    box-sizing: border-box;
    width: var(--dot);
    height: var(--dot);
    border: 1px solid var(--pm-color-primary-outline);
    border-radius: var(--pm-radius-full);
    background: var(--pm-color-primary-fill);
  }
</style>
