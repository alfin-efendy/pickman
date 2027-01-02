<script lang="ts">
  // A Field of an application, around any control, which may stand in something of the application's own and may
  // give way to another one.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons } from "@pickman/svelte/input-group"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Theme } from "@pickman/svelte/theme"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"
  import type { ComponentProps } from "svelte"

  import type { ControlName } from "./names-of-controls"

  type Props = {
    label?: string
    description?: string | undefined
    error?: string | undefined
    required?: boolean
    disabled?: boolean
    /** What the application gives the outermost element of the Field. */
    rest?: Record<string, unknown>
    /** `none` is a text that the application puts there while it waits for something. */
    control?: ControlName | "none"
    /** The options of the control itself. */
    own?: Record<string, unknown>
    /** How many elements of the application stand around the control. */
    around?: number
    /** Whether it says itself that motion is reduced. */
    reduced?: boolean
    /** The room that the application gives to the Field: `fit-content` asks how wide it wants to be. */
    room?: string
    onPress?: (what: string) => void
    onOther?: (what: string) => void
  }

  let {
    label = "Name",
    description,
    error,
    required = false,
    disabled = false,
    rest = {},
    control = "input",
    own = {},
    around = 0,
    reduced = false,
    room = "320px",
    onPress,
    onOther,
  }: Props = $props()

  const items = [
    { value: "less", label: "Less" },
    { value: "more", label: "More" },
  ]
  const told = {
    onfocus: () => onOther?.("focus"),
    onblur: () => onOther?.("blur"),
  }
  const texts = $derived({ ...told, ...own } as ComponentProps<typeof Input>)
</script>

{#snippet it(depth: number)}
  {#if depth > 0}
    <div>{@render it(depth - 1)}</div>
  {:else if control === "none"}
    <p>One moment</p>
  {:else if control === "input"}
    <Input {...texts} />
  {:else if control === "textarea"}
    <Textarea {...texts as ComponentProps<typeof Textarea>} />
  {:else if control === "input-group"}
    <InputGroup start="$">
      <Input {...texts} />
      <InputGroupEndButtons>
        <Button data-part="reset" size="sm" label="Reset" onPress={() => onPress?.("Reset")} />
      </InputGroupEndButtons>
    </InputGroup>
  {:else if control === "switch"}
    <Switch label="Its own" onCheckedChange={(now) => onPress?.(String(now))} {...own} />
  {:else if control === "checkbox"}
    <Checkbox label="Its own" onCheckedChange={(now) => onPress?.(String(now))} {...own} />
  {:else if control === "toggle"}
    <Toggle label="Its own" onPressedChange={(now) => onPress?.(String(now))} {...own} />
  {:else if control === "toggle-group"}
    <ToggleGroup {items} value="more" onValueChange={(now: string) => onPress?.(now)} {...own} />
  {:else if control === "radio-group"}
    <RadioGroup {items} value="more" onValueChange={(now) => onPress?.(now)} {...own} />
  {:else}
    <Button label="Its own" onPress={() => onPress?.("Its own")} {...own} />
  {/if}
{/snippet}

<Theme motion={reduced ? "reduced" : "system"}>
  <div data-part="room" style:width={room}>
    <Field {label} {description} {error} {required} {disabled} {...rest}>{@render it(around)}</Field>
  </div>
  <p id="of-the-application">Also on this device.</p>
  <!-- Safari passes by a button on Tab, unless it has a tabindex. -->
  <button data-part="other" type="button" tabindex="0">Elsewhere</button>
</Theme>
