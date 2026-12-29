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

  const tag = $derived(level !== undefined ? `h${level}` : "p")
  const isClamped = $derived(maxLines !== undefined && maxLines > 0)
</script>

<svelte:element
  this={tag}
  data-part="text"
  {...rest satisfies Rest<TypographyOptions>}
  class={["pm-typography pm-typography-text", rest.class]}
  data-variant={variant}
  data-tone={tone}
  data-max-lines={isClamped ? "set" : undefined}
  role={level !== undefined ? "heading" : undefined}
  aria-level={level}
  aria-label={isClamped ? text : undefined}
  style:--pm-typography-max-lines={isClamped ? maxLines : undefined}
>
  {#if isClamped}<span class="clamp">{text}</span>{:else}{text}{/if}
</svelte:element>

<style>
  @layer pickman {
    .pm-typography {
      margin: 0;
      width: fit-content;
      max-width: 100%;
    }

    .clamp {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: var(--pm-typography-max-lines);
      overflow: hidden;
    }
  }
</style>
