<script lang="ts">
  import "./look.css"

  import { setContext, type Snippet } from "svelte"

  import type { Props, Rest } from "../shared/rest"
  import { cardDefaults, type CardOptions } from "./look"

  let {
    title,
    description,
    level = cardDefaults.level,
    variant = cardDefaults.variant,
    children,
    ...rest
  }: Props<CardOptions> = $props()

  let action = $state<Snippet>()
  let footer = $state<Snippet>()

  setContext("pm-card-action", (snippet: Snippet | undefined) => (action = snippet))
  setContext("pm-card-footer", (snippet: Snippet | undefined) => (footer = snippet))

  const hasHeader = $derived(title !== undefined || description !== undefined || action !== undefined)
</script>

<div
  data-part="card"
  {...rest satisfies Rest<CardOptions>}
  class={["pm-card pm-card-card", rest.class]}
  data-variant={variant}
  role="none"
>
  {#if hasHeader}
    <div data-part="header" class="pm-card-header header">
      <div class="texts">
        {#if title !== undefined}
          <svelte:element this={`h${level}`} data-part="title" class="pm-card-title">{title}</svelte:element>
        {/if}
        {#if description !== undefined}
          <p data-part="description" class="pm-card-description">{description}</p>
        {/if}
      </div>
      {#if action}
        <div class="action">
          {@render action()}
        </div>
      {/if}
    </div>
  {/if}
  {#if children}{@render children()}{/if}
  {#if footer}
    <div data-part="footer" class="pm-card-footer">
      {@render footer()}
    </div>
  {/if}
</div>

<style>
  @layer pickman {
    .pm-card {
      display: flex;
      flex-direction: column;
      width: 100%;
    }

    .header {
      display: flex;
      align-items: center;
    }

    .texts {
      display: flex;
      flex-direction: column;
      gap: var(--pm-space-s2);
      flex: 1;
      min-width: 0;
    }

    .pm-card-title {
      margin: 0;
    }

    .pm-card-description {
      margin: 0;
    }

    .action {
      flex: none;
      display: flex;
      align-items: center;
    }

    @media (width < 640px) {
      .pm-card {
        padding-inline: var(--pm-space-s16);
        padding-block: var(--pm-space-s16);
      }
    }
  }
</style>
