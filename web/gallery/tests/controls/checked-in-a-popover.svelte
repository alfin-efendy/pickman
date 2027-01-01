<script lang="ts">
  // A Field whose text is checked when the focus leaves it, as in a form. It stands in a Popover or on the page.
  import { Badge } from "@pickman/svelte/badge"
  import { Button } from "@pickman/svelte/button"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Theme } from "@pickman/svelte/theme"

  type Props = {
    open?: boolean
    /** Whether the application takes what the Popover says. */
    takes?: boolean
    /** An error that the application sets by itself. */
    error?: string | undefined
    /** Whether it checks the text at all. */
    checks?: boolean
    where?: "in a panel" | "in a panel in a panel" | "on the page"
    badge?: string
    onPress?: (what: string) => void
  }

  let {
    open = $bindable(false),
    takes = true,
    error,
    checks = true,
    where = "in a panel",
    badge = "Saved",
    onPress,
  }: Props = $props()

  let fault = $state<string>()
</script>

{#snippet content()}
  <Button data-part="before" label="Go on" />
  <Field label="Your own" error={error ?? fault}>
    <Input data-part="input" value="#0" onblur={() => checks && (fault = "Enter a colour.")} />
  </Field>
  <Badge data-part="badge" label={badge} live />
{/snippet}

<Theme>
  {#if where === "on the page"}
    {@render content()}
  {:else}
    <Popover
      label="Settings"
      bind:open={
        () => open,
        (next) => {
          onPress?.(`${next}`)
          if (takes) open = next
        }
      }
    >
      <PopoverTrigger><Button data-part="control" label="Settings" /></PopoverTrigger>
      <PopoverContent>
        {#if where === "in a panel"}
          {@render content()}
        {:else}
          <Popover open label="Inner">
            <PopoverTrigger><Button label="Inner" /></PopoverTrigger>
            <PopoverContent>{@render content()}</PopoverContent>
          </Popover>
        {/if}
      </PopoverContent>
    </Popover>
  {/if}
  <Button data-part="behind" label="Behind" />
</Theme>
