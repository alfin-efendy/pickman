<script lang="ts">
  import "./look.css"

  import type { Props, Rest } from "../shared/rest"
  import { separatorDefaults, type SeparatorOptions } from "./look"

  let {
    orientation = separatorDefaults.orientation,
    decorative = separatorDefaults.decorative,
    ...rest
  }: Props<SeparatorOptions> = $props()
</script>

<div
  data-part="line"
  {...rest satisfies Rest<SeparatorOptions>}
  class={["pm-separator pm-separator-line", rest.class]}
  data-orientation={orientation}
  role={decorative ? "none" : "separator"}
  aria-orientation={!decorative && orientation === "vertical" ? "vertical" : undefined}
></div>

<style>
  @layer pickman {
    .pm-separator {
      flex: none;
    }

    .pm-separator[data-orientation="horizontal"] {
      width: 100%;
    }

    .pm-separator[data-orientation="vertical"] {
      align-self: stretch;
    }
  }
</style>
