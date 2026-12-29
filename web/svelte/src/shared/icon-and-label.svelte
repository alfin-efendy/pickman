<script lang="ts">
  // What stands in an entry of a row: its icon and its label.
  import type { Snippet } from "svelte"

  import { cutText } from "./cut-text"
  import Icon from "../theme/icon.svelte"
  import type { IconName } from "../tokens/icons"

  type Props = {
    /** The value of the entry. */
    value: string
    icon: IconName | Snippet | undefined
    /** The class of `look.css`, with its size. */
    iconClass: string
    /** Nothing where only the icon shows. */
    label: string | undefined
  }

  let { value, icon, iconClass, label }: Props = $props()

  const cut = cutText(() => label ?? "")
</script>

{#if icon !== undefined}
  <span data-part="icon/{value}" class={["icon", iconClass]}>
    {#if typeof icon === "string"}
      <Icon name={icon} width="100%" height="100%" />
    {:else}
      {@render icon()}
    {/if}
  </span>
{/if}
{#if label !== undefined}
  <span {...cut.attributes}>{label}</span>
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
