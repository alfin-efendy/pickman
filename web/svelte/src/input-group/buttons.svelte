<script lang="ts">
  // The Buttons at one end of an Input Group. They hear nothing of a Field around the group: its label and its texts
  // are those of the Input.
  import type { Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"

  import { setTightRoom } from "../shared/cut-text"
  import { setFieldScope } from "../shared/field-scope"
  import { keepsPress } from "../shared/held-press"

  type Props = {
    /** Whether the Input is disabled. The frame dims all of the group then. */
    isOff: boolean
    /** How many stand here. */
    count?: number | undefined
    children: Snippet
  }

  let { isOff, count = $bindable(), children }: Props = $props()

  setFieldScope({
    get disabled() {
      return isOff
    },
  })

  setTightRoom()

  let holder: HTMLElement
  /** Firefox leaves the focus on a Button that is disabled. */
  $effect(() => {
    if (!isOff) return
    const { activeElement } = holder.getRootNode() as Document | ShadowRoot
    if (holder.contains(activeElement)) (activeElement as HTMLElement).blur()
  })

  const counts: Attachment<HTMLElement> = (holder) => {
    // An open panel stands above the page and takes no room here.
    const look = () => void (count = holder.querySelectorAll(":scope > :not([popover])").length)
    look()
    const changes = new MutationObserver(look)
    changes.observe(holder, { childList: true })
    return () => changes.disconnect()
  }
</script>

<div bind:this={holder} data-buttons class="buttons" {@attach keepsPress} {@attach counts}>
  {@render children()}
</div>

<style>
  @layer pickman {
    /* Each stands in the row of the frame, where those of both ends share the room. */
    .buttons {
      display: contents;
    }

    /* From nothing up to its own width, all of them alike: so the widest gets narrower first. Its padding and its
       icon do not. The text of the group takes its share only behind them. */
    .buttons.buttons > :global(*) {
      flex: 10000 0 0px;
      max-width: max-content;
    }
  }
</style>
