<script lang="ts">
  // A Popover with something of HTML itself in its panel, which has ways of its own with the keys and the focus.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"

  type Props = {
    what?: "input" | "textarea" | "editable" | "not to be edited" | "radios" | "far apart"
    /** Whether what has the focus first is disabled. */
    disabled?: boolean
    onPress?: (value: unknown) => void
  }

  let { what = "input", disabled = false, onPress }: Props = $props()
</script>

<div style="position: absolute; top: 60px; left: 150px">
  <Popover label="Settings" onOpenChange={onPress}>
    <PopoverTrigger><Button data-part="control" label="Settings" /></PopoverTrigger>
    <PopoverContent>
      {#if what === "input"}
        <input data-part="first" value="abcdef" />
      {:else if what === "textarea"}
        <textarea data-part="first" rows="3">{"abcdef\n".repeat(40)}</textarea>
      {:else if what === "editable"}
        <div data-part="first" contenteditable="true">hello</div>
      {:else if what === "not to be edited"}
        <div contenteditable="false">hello</div>
        <div contenteditable="true" tabindex="-1">hello</div>
        <button data-part="first">Go on</button>
      {:else if what === "radios"}
        <label><input type="radio" name="size" /> Small</label>
        <label><input data-part="first" type="radio" name="size" checked /> Large</label>
      {:else}
        <button data-part="first" {disabled}>First</button>
      {/if}
      {#if what === "far apart" || what === "input" || what === "textarea"}
        <div style="height: 800px"></div>
        <button data-part="second">Second</button>
      {/if}
    </PopoverContent>
  </Popover>
</div>
<div style="height: 3000px"></div>
