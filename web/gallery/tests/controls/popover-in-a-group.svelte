<script lang="ts">
  // A Popover on a Button of an Input Group, which may stand in a Field, or right in a Field. Its panel holds
  // controls, a Field and a group of its own. Another Popover stands elsewhere on the page.
  import { Button } from "@pickman/svelte/button"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons } from "@pickman/svelte/input-group"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Switch } from "@pickman/svelte/switch"

  type Props = {
    around?: "group" | "field" | "group in a field"
    /** Of the Field around the group. */
    error?: string
    disabled?: boolean
    /** Of the outer Input. */
    invalid?: boolean
    isOff?: boolean
    /** The width of all of it, in px. */
    room?: number
    /** Buttons in front of the one with the panel, which take that room. */
    others?: string[]
    /** What the Button in the panel is called. */
    inside?: string
    /** Whether a Switch stands there too, in a Field of its own. */
    hasSwitch?: boolean
    open?: boolean
    elsewhere?: boolean
    onPress?: (what: string) => void
    onOther?: (what: string) => void
  }

  let {
    around = "group",
    error,
    disabled = false,
    invalid = false,
    isOff = false,
    room = 400,
    others = [],
    inside = "Go",
    hasSwitch = false,
    open = $bindable(false),
    elsewhere = $bindable(false),
    onPress,
    onOther,
  }: Props = $props()
</script>

{#snippet popover()}
  <Popover label="Settings" bind:open onOpenChange={(now) => onPress?.(`panel ${now}`)}>
    <PopoverTrigger><Button data-part="control" label="Settings" size="sm" /></PopoverTrigger>
    <PopoverContent>
      <Input data-part="first" label="Colour" value="abcdef" />
      <Button data-part="inside" label={inside} size="sm" onPress={() => onPress?.(inside)} />
      {#if hasSwitch}
        <Field data-use="sounds" label="Sounds">
          <Switch label="On" onCheckedChange={(now) => onPress?.(`sounds ${now}`)} />
        </Field>
      {/if}
      <Field data-use="inner" label="Notes" description="Kept here.">
        <InputGroup start="#" end="in it"><Input data-part="second" value="12" /></InputGroup>
      </Field>
    </PopoverContent>
  </Popover>
{/snippet}

{#snippet group()}
  <InputGroup start="$" end="per day">
    <Input
      data-part="outer"
      label="Daily limit"
      value="25.00"
      {invalid}
      disabled={isOff}
      onfocus={() => onOther?.("focus")}
      onblur={() => onOther?.("blur")}
    />
    <InputGroupEndButtons>
      {#each others as label (label)}<Button data-part="other" {label} size="iconSm" icon="copy" />{/each}
      {@render popover()}
    </InputGroupEndButtons>
  </InputGroup>
{/snippet}

<div style="width: {room}px">
  {#if around === "group"}
    {@render group()}
  {:else}
    <Field label="Daily limit" description="Sessions stop here." {error} {disabled}>
      {#if around === "field"}{@render popover()}{:else}{@render group()}{/if}
    </Field>
  {/if}
</div>
<div data-use="elsewhere" style="position: absolute; top: 20px">
  <Popover label="Elsewhere" bind:open={elsewhere} onOpenChange={(now) => onPress?.(`elsewhere ${now}`)}>
    <PopoverTrigger><Button data-part="control" label="Elsewhere" size="sm" /></PopoverTrigger>
    <PopoverContent>Nothing much</PopoverContent>
  </Popover>
</div>
