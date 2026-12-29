<script lang="ts">
  import "./look.css"

  import type { Contents as Found } from "../shared/content-scope"
  import Contents from "../shared/contents.svelte"
  import type { Props, Rest } from "../shared/rest"
  import { itemDefaults, itemNumbers, type ItemOptions } from "./look"

  let {
    title,
    description,
    variant = itemDefaults.variant,
    orientation = itemDefaults.orientation,
    children,
    ...rest
  }: Props<ItemOptions> = $props()

  let found = $state.raw<Found>()
</script>

<div
  data-part="item"
  {...rest satisfies Rest<ItemOptions>}
  class={["pm-item pm-item-item", rest.class]}
  data-variant={variant}
  data-orientation={orientation}
  style:--pm-item-actions-gap="{itemNumbers.actionsGap}px"
>
  <Contents owner="Item" bind:found {children} />
  {#if found?.["media"]}
    <div data-part="media" class="pm-item-media media">{@render found["media"]()}</div>
  {/if}
  <div data-part="texts" class="pm-item-texts texts">
    <span data-part="title" class="pm-item-title">{title}</span>
    {#if description !== undefined}
      <span data-part="description" class="pm-item-description">{description}</span>
    {/if}
  </div>
  {#if found?.["actions"]}
    <div data-part="actions" class="pm-item-actions actions">{@render found["actions"]()}</div>
  {/if}
</div>

<style>
  @layer pickman {
    .pm-item {
      display: flex;
      align-items: center;
      width: 100%;
      overflow-wrap: break-word;
    }

    .texts {
      display: flex;
      flex: 1;
      flex-direction: column;
      min-width: 0;
    }

    .media,
    .actions {
      display: flex;
      flex: none;
      align-items: center;
    }

    .actions {
      flex-wrap: wrap;
      gap: var(--pm-space-s8);
      max-width: 100%;
    }

    /* The actions take a line of their own, below the media and the text. */
    .pm-item[data-orientation="vertical"] {
      flex-wrap: wrap;
      row-gap: var(--pm-item-actions-gap);
    }

    .pm-item[data-orientation="vertical"] > .actions {
      width: 100%;
    }

    /* Below the breakpoint `compact`. */
    @media (width < 640px) {
      .pm-item[data-orientation="responsive"] {
        flex-wrap: wrap;
        row-gap: var(--pm-item-actions-gap);
      }

      .pm-item[data-orientation="responsive"] > .actions {
        width: 100%;
      }
    }
  }
</style>
