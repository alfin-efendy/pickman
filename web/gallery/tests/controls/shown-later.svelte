<script lang="ts">
  // A Textarea that comes once a test has set the page up.
  import { Textarea } from "@pickman/svelte/textarea"
  import type { ComponentProps } from "svelte"

  type Props = { isShown?: boolean; width?: number; own?: ComponentProps<typeof Textarea> }

  let { isShown = false, width = 300, own = {} }: Props = $props()
</script>

<div style:width="{width}px">
  {#if isShown}
    <Textarea label="Notes" {...own} />
  {/if}
</div>
<p data-part="other">What stands below.</p>
