<script lang="ts">
  import "./look.css"

  import type { Contents as Found } from "../shared/content-scope"
  import Contents from "../shared/contents.svelte"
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

  let found = $state.raw<Found>()

  const hasTexts = $derived(title !== undefined || description !== undefined)
  const heading = { "data-part": "title", class: "pm-card-title text" }
</script>

<div
  data-part="card"
  {...rest satisfies Rest<CardOptions>}
  class={["pm-card pm-card-card", rest.class]}
  data-variant={variant}
>
  {#if hasTexts || found?.["action"]}
    <div data-part="header" class="pm-card-header header">
      {#if hasTexts}
        <div data-part="texts" class="pm-card-texts column texts">
          {#if title !== undefined}
            <!-- Not one <svelte:element>, for the reason that Typography gives. -->
            {#if level === 1}
              <h1 {...heading}>{title}</h1>
            {:else if level === 2}
              <h2 {...heading}>{title}</h2>
            {:else if level === 3}
              <h3 {...heading}>{title}</h3>
            {:else if level === 4}
              <h4 {...heading}>{title}</h4>
            {:else if level === 5}
              <h5 {...heading}>{title}</h5>
            {:else}
              <h6 {...heading}>{title}</h6>
            {/if}
          {/if}
          {#if description !== undefined}
            <p data-part="description" class="pm-card-description text">{description}</p>
          {/if}
        </div>
      {/if}
      {#if found?.["action"]}
        <div data-part="action" class="pm-card-action action">{@render found["action"]()}</div>
      {/if}
    </div>
  {/if}
  <div data-part="content" class="pm-card-content column">
    <Contents owner="Card" bind:found {children} />
  </div>
  {#if found?.["footer"]}
    <div data-part="footer" class="pm-card-footer footer">{@render found["footer"]()}</div>
  {/if}
</div>

<style>
  @layer pickman {
    .pm-card {
      display: flex;
      flex-direction: column;
      width: 100%;
      overflow-wrap: break-word;
    }

    .column {
      display: flex;
      flex-direction: column;
    }

    .header {
      display: flex;
      align-items: center;
    }

    .texts {
      flex: 1;
      min-width: 0;
    }

    .text {
      margin: 0;
    }

    .action {
      flex: none;
      max-width: 100%;
      margin-inline-start: auto;
    }

    .footer {
      align-self: flex-start;
      max-width: 100%;
    }
  }
</style>
