<script lang="ts">
  // What a Field gives to the control in it, set by hand, because Field itself comes later.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Input } from "@pickman/svelte/input"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Toggle } from "@pickman/svelte/toggle"
  import { ToggleGroup } from "@pickman/svelte/toggle-group"

  import { setFieldScope } from "../../../svelte/src/shared/field-scope"

  type Props = {
    control?:
      | "switch"
      | "button"
      | "toggle"
      | "toggle-group"
      | "checkbox"
      | "radio-group"
      | "input"
      | "textarea"
    description?: boolean
    error?: boolean
    required?: boolean
    disabled?: boolean
    /** The options of the control itself. */
    own?: Record<string, unknown>
  }

  let {
    control = "switch",
    description = false,
    error = false,
    required = false,
    disabled = false,
    own = {},
  }: Props = $props()

  setFieldScope({
    id: "the-control",
    label: "the-label",
    get description() {
      return description ? "the-description" : undefined
    },
    get error() {
      return error ? "the-error" : undefined
    },
    get required() {
      return required
    },
    get disabled() {
      return disabled
    },
  })

  const items = [
    { value: "less", label: "Less" },
    { value: "more", label: "More" },
  ]
</script>

<label id="the-label" for="the-control">Motion</label>
{#if control === "switch"}
  <Switch label="Reduce motion" checked {...own} />
{:else if control === "toggle"}
  <Toggle label="Reduce motion" {...own} />
{:else if control === "toggle-group"}
  <ToggleGroup label="Its own label" {items} value="less" {...own} />
{:else if control === "checkbox"}
  <Checkbox label="Reduce motion" {...own} />
{:else if control === "radio-group"}
  <RadioGroup label="Its own label" {items} value="less" {...own} />
{:else if control === "input"}
  <Input {...own} />
{:else if control === "textarea"}
  <Textarea {...own} />
{:else}
  <Button label="Choose a folder" {...own} />
{/if}
{#if description}<p id="the-description">Nothing glides or grows.</p>{/if}
{#if error}<p id="the-error">Turn this on.</p>{/if}
<p id="of-the-application">Also on this device.</p>
