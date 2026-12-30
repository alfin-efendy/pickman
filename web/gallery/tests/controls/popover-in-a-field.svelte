<script lang="ts">
  // An open Popover in a Field, which gives everything that it can to the control in it, and in a theme that
  // the application changes. Field itself comes later, so its scope is set by hand.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Switch } from "@pickman/svelte/switch"
  import { Theme } from "@pickman/svelte/theme"

  import { setFieldScope } from "../../../svelte/src/shared/field-scope"

  type Props = {
    disabled?: boolean
    mode?: "light" | "dark"
    primary?: string
    onPress?: (open: boolean) => void
  }

  let { disabled = false, mode = "light", primary, onPress }: Props = $props()

  setFieldScope({
    error: "the-error",
    get disabled() {
      return disabled
    },
  })
</script>

<Theme {mode} {...primary !== undefined && { primary }}>
  <Popover open label="Settings" onOpenChange={onPress}>
    <PopoverTrigger><Button data-part="control" label="Settings" /></PopoverTrigger>
    <PopoverContent>
      <Switch data-part="switch" label="Reduce motion" />
      <Button data-part="first" label="Apply" />
    </PopoverContent>
  </Popover>
  <p id="the-error">Choose one of them.</p>
</Theme>
