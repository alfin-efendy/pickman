<script lang="ts">
  // Records of an application, one Field for each, which it reorders and adds to as it likes.
  import { Button } from "@pickman/svelte/button"
  import { Field } from "@pickman/svelte/field"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons } from "@pickman/svelte/input-group"
  import { Switch } from "@pickman/svelte/switch"

  type Row = { id: string; label: string; error?: string; disabled?: boolean }
  type Props = {
    rows?: Row[]
    kind?: "switch" | "group"
    /** Whether each record keeps its elements, as one with a key does. Else they stay in their place. */
    keyed?: boolean
    onPress?: (what: string) => void
    onOther?: (what: string) => void
  }

  let { rows = [], kind = "switch", keyed = true, onPress, onOther }: Props = $props()
</script>

{#snippet record({ id, label, error, disabled = false }: Row)}
  <div data-part="row/{id}">
    <Field {label} {error} {disabled}>
      {#if kind === "switch"}
        <Switch label="On" onCheckedChange={() => onPress?.(id)} />
      {:else}
        <InputGroup start="$">
          <Input onfocus={() => onOther?.(id)} />
          <InputGroupEndButtons>
            <Button label="Delete" size="sm" onPress={() => onPress?.(id)} />
          </InputGroupEndButtons>
        </InputGroup>
      {/if}
    </Field>
  </div>
{/snippet}

{#if keyed}
  {#each rows as row (row.id)}{@render record(row)}{/each}
{:else}
  {#each rows as row}{@render record(row)}{/each}
{/if}
