<script lang="ts">
  // A text field in an application whose theme changes while it is open.
  import { Input } from "@pickman/svelte/input"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Theme } from "@pickman/svelte/theme"
  import { untrack, type ComponentProps } from "svelte"

  type Props = {
    kind?: "input" | "textarea"
    sans?: string
    mode?: "light" | "dark"
    /** Another number mounts the field anew. */
    which?: number
    own?: Pick<ComponentProps<typeof Input> & ComponentProps<typeof Textarea>, "value" | "placeholder">
  }

  let { kind = "textarea", sans = "Inter", mode = "light", which = 1, own = {} }: Props = $props()

  /** Only the theme changes, and nothing tells the field of it. */
  const given = untrack(() => own)
</script>

<Theme fonts={{ sans }} {mode}>
  <div style:width="180px">
    {#key which}
      {#if kind === "input"}
        <Input label="Name" {...given} />
      {:else}
        <Textarea label="Notes" {...given} />
      {/if}
    {/key}
  </div>
</Theme>
