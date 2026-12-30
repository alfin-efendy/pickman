<script lang="ts">
  // The place of the Input in an Input Group. The Input draws no frame of its own in here. `bind:input` gives
  // it to the group, also on a server, which then draws the group once more: its frame stands before the Input.
  import type { Snippet } from "svelte"

  import { setInputGroupScope, type InputInGroup } from "./input-group-scope"

  type Props = {
    /** The ids of the texts of the group, which are announced with the Input. */
    description?: string | undefined
    input?: InputInGroup | undefined
    children?: Snippet | undefined
  }

  let { description, input = $bindable(), children }: Props = $props()

  /** What is there now. While a component goes, Svelte gives it the value from before for `input`. */
  let now: InputInGroup | undefined

  setInputGroupScope({
    get description() {
      return description
    },
    join(it) {
      input = now = it
      return () => {
        // One that goes may have been followed by another one already.
        if (now === it) input = now = undefined
      }
    },
  })
</script>

{@render children?.()}
