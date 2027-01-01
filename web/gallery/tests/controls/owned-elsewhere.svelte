<script lang="ts">
  // Controls that stand in one form and belong to another one, by the attribute `form` of HTML.
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Input } from "@pickman/svelte/input"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Textarea } from "@pickman/svelte/textarea"

  type Props = { kind?: string; onPress?: (value: unknown) => void }

  let { kind = "input", onPress }: Props = $props()

  let text = $state("first")
  let checked = $state(false)
  let where = $state<string | null>("project")

  const items = [
    { value: "project", label: "This project" },
    { value: "everywhere", label: "Everywhere" },
  ]
  /** The control that is here, with all that a control of HTML has too. */
  const own = { name: "it", label: "It", form: "owner" }
</script>

<form id="owner"><button type="reset">Reset the owner</button></form>
<form id="around">
  {#if kind === "input"}
    <Input {...own} bind:value={text} onValueChange={onPress} />
  {:else if kind === "textarea"}
    <Textarea {...own} bind:value={text} onValueChange={onPress} />
  {:else if kind === "checkbox"}
    <Checkbox {...own} bind:checked onCheckedChange={onPress} />
  {:else if kind === "switch"}
    <Switch {...own} bind:checked onCheckedChange={onPress} />
  {:else}
    <RadioGroup {...own} {items} bind:value={where} onValueChange={onPress} />
  {/if}
  <button type="reset">Reset the form around it</button>
</form>
<output>{JSON.stringify({ text, checked, where })}</output>
