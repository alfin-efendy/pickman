<script lang="ts">
  // One record of an application: a Field around an Input Group or a Switch, a Button in the group, and a label of
  // HTML for that Button. The application changes all of it as it likes, also while the user holds something.
  import { Button } from "@pickman/svelte/button"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons } from "@pickman/svelte/input-group"
  import { Switch } from "@pickman/svelte/switch"
  import type { ComponentProps } from "svelte"

  type Props = {
    /** Another one puts a new Field with all that stands in it in the place of the old one. */
    row?: number
    /** Another one does so with the Button alone, and with the Input alone. */
    buttons?: number
    input?: number
    label?: string
    control?: "group" | "switch"
    /** The options of the control, of the Button, and of the group. */
    own?: Record<string, unknown>
    button?: Partial<ComponentProps<typeof Button>>
    group?: Record<string, unknown>
    onPress?: (what: string) => void
    onOther?: (what: string) => void
  }

  let {
    row = 1,
    buttons = 1,
    input = 1,
    label = "Edit blue",
    control = "group",
    own = {},
    button = {},
    group = {},
    onPress,
    onOther,
  }: Props = $props()

  const name = $derived(button.label ?? "Save")
</script>

<div style="width: 320px">
  {#key row}
    <Field {label}>
      {#if control === "switch"}
        <Switch label="On" onCheckedChange={() => onPress?.(label)} {...own} />
      {:else}
        <InputGroup start="$" {...group}>
          {#key input}<Input onfocus={() => onOther?.("focus")} {...own} />{/key}
          <InputGroupEndButtons>
            {#key buttons}
              <Button size="sm" {...button} label={name} onPress={() => onPress?.(name)} />
            {/key}
          </InputGroupEndButtons>
        </InputGroup>
      {/if}
    </Field>
  {/key}
</div>
<label data-part="outside" for={button.id}>For the Button</label>
<button data-part="other" type="button">Elsewhere</button>
<span id="save-name" aria-label="Save">Action</span>
<span id="wipe-name" aria-label="Wipe">Action</span>
