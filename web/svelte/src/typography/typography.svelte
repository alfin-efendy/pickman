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
</script>

<svelte:element
  this={level === undefined ? "p" : `h${level}`}
  data-part="text"
  {...rest satisfies Rest<TypographyOptions>}
  class={["pm-typography pm-typography-text", rest.class]}
  data-variant={variant}
  data-tone={tone}
  data-level={level === undefined ? undefined : "set"}
  data-max-lines={maxLines === undefined ? undefined : "set"}
  style:--pm-typography-max-lines={maxLines}
>
  {text}
</svelte:element>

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
