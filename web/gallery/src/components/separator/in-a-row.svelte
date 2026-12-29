<script lang="ts">
  import { Separator, type SeparatorOptions } from "@pickman/svelte/separator"

  import { textStyle } from "../../text-style"

  let options: SeparatorOptions = $props()
</script>

<div style={textStyle("body")}>
  <span>General</span>
  <Separator {...options} />
  <span>Model</span>
</div>

<style>
  div {
    display: flex;
    gap: var(--pm-space-s12);
    color: var(--pm-color-foreground);
  }
</style>
