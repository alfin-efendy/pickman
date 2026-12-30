<script lang="ts">
  import "./look.css"

  import type { Props, Rest } from "../shared/rest"
  import { typographyDefaults, type TypographyOptions } from "./look"

  let {
    text,
    variant = typographyDefaults.variant,
    tone = typographyDefaults.tone,
    level,
    maxLines,
    ...rest
  }: Props<TypographyOptions> = $props()

  const attributes = $derived({
    "data-part": "text",
    ...(rest satisfies Rest<TypographyOptions>),
    class: ["pm-typography pm-typography-text", rest.class],
    "data-variant": variant,
    "data-tone": tone,
    "data-level": level === undefined ? undefined : "set",
    "data-max-lines": maxLines === undefined ? undefined : "set",
  })
</script>

<!-- An element for each level, and not one <svelte:element>: the oldest Svelte puts that in once more when the scripts
     take over a page from a server, and a text that the user has selected in it is selected no more. -->
{#if level === undefined}
  <p {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</p>
{:else if level === 1}
  <h1 {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</h1>
{:else if level === 2}
  <h2 {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</h2>
{:else if level === 3}
  <h3 {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</h3>
{:else if level === 4}
  <h4 {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</h4>
{:else if level === 5}
  <h5 {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</h5>
{:else}
  <h6 {...attributes} style:--pm-typography-max-lines={maxLines}>{text}</h6>
{/if}

<style>
  @layer pickman {
    .pm-typography {
      width: fit-content;
      max-width: 100%;
      margin: 0;
      overflow-wrap: break-word;
    }

    /* All of the text stands on the page, so a screen reader gets the whole of it. */
    .pm-typography[data-max-lines] {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: var(--pm-typography-max-lines);
      line-clamp: var(--pm-typography-max-lines);
      overflow: hidden;
    }
  }
</style>
