<script lang="ts">
  // A Popover beside the Input of an Input Group, with text fields in its panel. The group itself comes later, so
  // its scope is set as in input-in-a-group.svelte.
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Textarea } from "@pickman/svelte/textarea"

  import GroupedInput from "../../../svelte/src/shared/grouped-input.svelte"
  import type { InputInGroup } from "../../../svelte/src/shared/input-group-scope"

  let { onPress }: { onPress?: (value: unknown) => void } = $props()

  let input = $state.raw<InputInGroup>()
</script>

<div data-part="other" style="display: flex; gap: 8px; padding: 20px">
  <span id="in-front">$</span>
  <GroupedInput bind:input description="in-front">
    <Input data-part="label" label="Daily limit" value="25.00" />
    <Popover label="Settings" onOpenChange={onPress}>
      <PopoverTrigger><Button data-part="control" label="Settings" /></PopoverTrigger>
      <PopoverContent>
        <Input data-part="first" label="Name" value="abcdef" invalid />
        <Textarea data-part="second" label="Notes" value="abcdef" />
      </PopoverContent>
    </Popover>
  </GroupedInput>
</div>
<!-- What the group knows of its Input. -->
<output data-part="reset">{input ? `${input.isFocused} ${input.isInvalid}` : "none"}</output>
