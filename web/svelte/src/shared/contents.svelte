<script lang="ts">
  // Draws the content of a component and finds in it what belongs elsewhere, such as the <CardAction> of a
  // Card. `bind:found` tells the component, also on a server, which then draws it once more.
  import type { Snippet } from "svelte"

  import { setContentScope, type Contents } from "./content-scope"

  type Props = {
    /** The component whose contents these are, such as `Card`. */
    owner: string
    found?: Contents | undefined
    children?: Snippet | undefined
  }

  let { owner, found = $bindable(), children }: Props = $props()

  /** What is there now. While a component goes, Svelte gives it the values from before for `found`. */
  let now: Contents = {}
  // svelte-ignore state_referenced_locally
  setContentScope(owner, (name, content, instead) => {
    // One that goes may have been followed by another one already.
    if (content === undefined && now[name] !== instead) return
    found = now = { ...now, [name]: content }
  })
</script>

{@render children?.()}
