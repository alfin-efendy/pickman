<script lang="ts">
  // A Popover whose panel holds one thing, as wide as that is by itself: a text field of any kind, a Field around
  // something, or something that is no field.
  import { Button } from "@pickman/svelte/button"
  import { Checkbox } from "@pickman/svelte/checkbox"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup } from "@pickman/svelte/input-group"
  import { Popover, PopoverContent, PopoverTrigger, type PopoverOptions } from "@pickman/svelte/popover"
  import { RadioGroup } from "@pickman/svelte/radio-group"
  import { Switch } from "@pickman/svelte/switch"
  import { Textarea } from "@pickman/svelte/textarea"
  import { Theme } from "@pickman/svelte/theme"

  import type { FieldInAPanel } from "./what-fills-a-panel"

  type Props = {
    what?: FieldInAPanel | "Button" | "plain"
    /** How it stands in the panel. */
    how?:
      "alone" | "in a row" | "in a row of boxes" | "beside an icon" | "in a panel in a panel" | "on the page"
    /** A width that the application gives it. */
    width?: string | undefined
    description?: string | undefined
    error?: string | undefined
    side?: PopoverOptions["side"]
    align?: PopoverOptions["align"]
    left?: string
  }

  let {
    what = "Input",
    how = "alone",
    width,
    description = "Kept here.",
    error,
    side = "bottom",
    align = "start",
    left = "calc(50% - 40px)",
  }: Props = $props()
  const style = $derived(width && `width: ${width}`)
</script>

{#snippet one(name: string)}
  {#if what === "Input"}
    <Input data-part={name} label="Name" {style} />
  {:else if what === "Textarea"}
    <Textarea data-part={name} label="Name" {style} />
  {:else if what === "Input Group"}
    <InputGroup data-part={name} end="per day" {style}><Input label="Name" /></InputGroup>
  {:else if what === "Button"}
    <Button data-part={name} label="Reset" />
  {:else if what === "plain"}
    <span data-part={name} style="display: inline-block; width: 100px; height: 20px"></span>
  {:else}
    <Field data-part={name} label="Your own" {description} {error} {style}>
      {#if what === "Field"}<Input />
      {:else if what === "Field with an Input Group"}<InputGroup start="#"><Input /></InputGroup>
      {:else if what === "Field with a Checkbox"}<Checkbox label="On" />
      {:else if what === "Field with a Switch"}<Switch label="On" />
      {:else}<RadioGroup items={[{ value: "a", label: "A" }]} />{/if}
    </Field>
  {/if}
{/snippet}

{#snippet panel(inside: typeof content)}
  <Popover open label="Settings" {side} {align}>
    <PopoverTrigger><Button data-part="control" label="Settings" /></PopoverTrigger>
    <PopoverContent>{@render inside()}</PopoverContent>
  </Popover>
{/snippet}

{#snippet content()}
  {#if how === "in a row"}
    <div data-part="row" style="display: flex; gap: 8px">{@render one("it")}{@render one("other")}</div>
  {:else if how === "in a row of boxes"}
    <div data-part="row" style="display: flex; gap: 8px">
      <div style="flex: 1">{@render one("it")}</div>
      <div style="flex: 1">{@render one("other")}</div>
    </div>
  {:else if how === "beside an icon"}
    <div data-part="row" style="display: grid; grid-template-columns: 20px auto; gap: 8px">
      <span></span>
      <div>{@render one("it")}</div>
    </div>
  {:else}
    {@render one("it")}
  {/if}
{/snippet}

{#snippet nested()}{@render panel(content)}{/snippet}

<Theme>
  {#if how === "on the page"}
    <div style="width: max-content">{@render one("it")}</div>
  {:else}
    <div style="position: absolute; top: 200px; left: {left}">
      {@render panel(how === "in a panel in a panel" ? nested : content)}
    </div>
  {/if}
</Theme>
