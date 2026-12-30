<script lang="ts">
  // A Popover in one or two shadow roots, and one in whose panel another stands in a root of its own.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"

  import APopover from "./a-popover.svelte"
  import InARoot from "./in-a-root.svelte"
  import OnItsOwn from "./popover-on-its-own.svelte"

  type Props = {
    mode?: ShadowRootMode
    depth?: 1 | 2
    inside?: "controls" | "popover"
    /** Whether the root stands in the panel of a Popover of the page. */
    isInAPanel?: boolean
    onPress?: (value: unknown) => void
    onOther?: (value: unknown) => void
  }

  let { mode, depth, inside = "controls", isInAPanel = false, onPress, onOther }: Props = $props()
</script>

{#if isInAPanel}
  <div style="position: absolute; top: 20px; left: 200px">
    <Popover label="Outer" onOpenChange={(open) => onPress?.(`outer ${open}`)}>
      <PopoverTrigger><Button data-part="control" label="Outer" /></PopoverTrigger>
      <PopoverContent>
        <InARoot component={OnItsOwn} props={{ onPress }} {mode} {depth} />
      </PopoverContent>
    </Popover>
  </div>
{:else}
  <InARoot component={APopover} props={{ left: 200, top: 60, inside, onPress, onOther }} {mode} {depth} />
{/if}
<div data-part="other" style="position: absolute; top: 330px; left: 20px">Beside it</div>
