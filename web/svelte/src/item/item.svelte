<script lang="ts">
  import "./look.css"

  import { setContext, type Snippet } from "svelte"

  import type { Props, Rest } from "../shared/rest"
  import { itemDefaults, type ItemOptions } from "./look"

  let {
    title,
    description,
    variant = itemDefaults.variant,
    orientation = itemDefaults.orientation,
    children,
    ...rest
  }: Props<ItemOptions> = $props()

  let media = $state<Snippet>()
  let actions = $state<Snippet>()

  setContext("pm-item-media", (snippet: Snippet | undefined) => (media = snippet))
  setContext("pm-item-actions", (snippet: Snippet | undefined) => (actions = snippet))
</script>

<div
  data-part="item"
  {...rest satisfies Rest<ItemOptions>}
  class={["pm-item pm-item-item", rest.class]}
  data-variant={variant}
  data-orientation={orientation}
  role="none"
>
  {#if media}
    <div data-part="media" class="pm-item-media media">
      {@render media()}
    </div>
  {/if}
  <div class="texts">
    <span data-part="title" class="pm-item-title">{title}</span>
    {#if description !== undefined}
      <span data-part="description" class="pm-item-description description">{description}</span>
    {/if}
  </div>
  {#if actions}
    <div data-part="actions" class="pm-item-actions actions">
      {@render actions()}
    </div>
  {/if}
  {#if children}{@render children()}{/if}
</div>

<style>
  @layer pickman {
    .pm-item {
      display: flex;
      align-items: center;
      width: 100%;
    }

    .pm-item[data-orientation="vertical"] {
      flex-wrap: wrap;
      row-gap: var(--pm-space-s8);
    }

    .pm-item[data-orientation="responsive"] {
      flex-wrap: wrap;
      row-gap: var(--pm-space-s8);
    }

    @media (width >= 640px) {
      .pm-item[data-orientation="responsive"] {
        flex-wrap: nowrap;
      }
    }

    .texts {
      display: flex;
      flex-direction: column;
      gap: var(--pm-space-s2);
      flex: 1;
      min-width: 0;
    }

    .pm-item-title {
      margin: 0;
    }

    .description {
      user-select: text;
      cursor: text;
    }

    .pm-item-description {
      margin: 0;
    }

    .media {
      flex: none;
    }

    .actions {
      flex: none;
    }

    .pm-item[data-orientation="vertical"] > .actions,
    .pm-item[data-orientation="responsive"] > .actions {
      flex-basis: 100%;
    }

    @media (width >= 640px) {
      .pm-item[data-orientation="responsive"] > .actions {
        flex-basis: auto;
      }
    }
  }
</style>
