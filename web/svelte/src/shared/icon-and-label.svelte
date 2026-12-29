<script lang="ts">
  // What stands in an entry of a row: its icon and its label. In the pill it stands a second time.
  import type { Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"

  import { cutText } from "./cut-text"
  import Icon from "../theme/icon.svelte"
  import type { IconName } from "../tokens/icons"

  type Props = {
    icon: IconName | Snippet | undefined
    /** The class of `look.css`, with its size. */
    iconClass: string
    /** Nothing where only the icon shows. */
    label: string | undefined
    /** The one in the pill. What an application draws in it can neither be pressed nor take the focus. */
    isCopy: boolean
  }

  let { icon, iconClass, label, isCopy }: Props = $props()

  const cut = cutText(() => label ?? "")

  /** An id stands once on a page. What a drawing refers to is found in the first one. */
  const withoutIds: Attachment = (copy) => {
    const strip = () => copy.querySelectorAll("[id]").forEach((one) => one.removeAttribute("id"))
    strip()
    const changes = new MutationObserver(strip)
    changes.observe(copy, { subtree: true, childList: true, attributeFilter: ["id"] })
    return () => changes.disconnect()
  }
</script>

{#if icon !== undefined}
  <span class={["icon", iconClass]} inert={isCopy} {@attach isCopy && withoutIds}>
    {#if typeof icon === "string"}
      <Icon name={icon} width="100%" height="100%" />
    {:else}
      {@render icon()}
    {/if}
  </span>
{/if}
{#if label !== undefined}
  <span {...isCopy ? { "data-cut-text": "" } : cut.attributes}>{label}</span>
{/if}

<style>
  @layer pickman {
    .icon {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }

    .icon > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
</style>
