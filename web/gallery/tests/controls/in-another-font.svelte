<script lang="ts">
  // A Textarea in an application whose theme gets another font while it is open.
  import { Textarea } from "@pickman/svelte/textarea"
  import { Theme } from "@pickman/svelte/theme"
  import { untrack, type ComponentProps } from "svelte"

  type Props = {
    sans?: string
    /** Another number mounts the Textarea anew. */
    which?: number
    own?: ComponentProps<typeof Textarea>
  }

  let { sans = "Inter", which = 1, own = {} }: Props = $props()

  /** Only the font changes, and nothing tells the Textarea of it. */
  const given = untrack(() => own)
</script>

<Theme fonts={{ sans }}>
  <div style:width="180px">
    {#key which}<Textarea label="Notes" {...given} />{/key}
  </div>
</Theme>
