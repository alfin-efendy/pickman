<script lang="ts">
  import "./look.css"

  import type { Props, Rest } from "../shared/rest"
  import { labelDefaults, type LabelOptions } from "./look"

  let { text, control, disabled = labelDefaults.disabled, ...rest }: Props<LabelOptions> = $props()
</script>

<!-- A <label> sends its click to its `for` control. That gives it the focus, and a Checkbox or Switch
     also changes: the browser fires click on the control. A Radio Group gets the focus on whatever the
     browser picks (the first or the chosen one). -->
<label
  data-part="text"
  {...rest satisfies Rest<LabelOptions>}
  class={["pm-label pm-label-text", rest.class]}
  for={control}
  data-state-disabled={disabled || undefined}
>
  {text}
</label>

<style>
  @layer pickman {
    .pm-label {
      display: inline;
      cursor: pointer;
    }

    .pm-label[data-state-disabled] {
      cursor: default;
    }
  }
</style>
