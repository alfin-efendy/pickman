<script lang="ts">
  // A Popover with something in its panel that has ways of its own with the keys and the focus: a text field of
  // the kit or of HTML, or another thing of HTML itself.
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Textarea } from "@pickman/svelte/textarea"

  type Props = {
    what?:
      "Input" | "Textarea" | "input" | "textarea" | "editable" | "not to be edited" | "radios" | "far apart"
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
      {#if what === "Input"}
        <Input data-part="first" label="Name" value="abcdef" />
      {:else if what === "Textarea"}
        <Textarea data-part="first" label="Notes" maxRows={3} value={"abcdef\n".repeat(40)} />
      {:else if what === "input"}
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
      {#if ["far apart", "input", "textarea"].includes(what.toLowerCase())}
        <div style="height: 800px"></div>
        <!-- Safari passes by a button on Tab, unless it has a tabindex. -->
        <button data-part="second" tabindex="0">Second</button>
      {/if}
    </PopoverContent>
  </Popover>
</div>
<div style="height: 3000px"></div>
