<script lang="ts">
  // An application that makes another text of what the user types, or sets one of its own meanwhile.
  import { Input } from "@pickman/svelte/input"
  import { Textarea } from "@pickman/svelte/textarea"

  type Props = {
    kind?: "input" | "textarea"
    how?: "as it is" | "capitals" | "digits"
    /** What the application sets, at the start and whenever this changes. */
    text?: string
    onPress?: (value: string) => void
  }

  let { kind = "input", how = "as it is", text = "", onPress }: Props = $props()

  const MAKE = {
    "as it is": (typed: string) => typed,
    capitals: (typed: string) => typed.toUpperCase(),
    digits: (typed: string) => typed.replace(/\D/g, ""),
  }

  // svelte-ignore state_referenced_locally
  let value = $state(text)
  $effect.pre(() => void (value = text))
</script>

{#if kind === "input"}
  <Input
    label="Text"
    bind:value={() => value, (typed) => (value = MAKE[how](typed))}
    onValueChange={onPress}
  />
{:else}
  <Textarea
    label="Text"
    bind:value={() => value, (typed) => (value = MAKE[how](typed))}
    onValueChange={onPress}
  />
{/if}
<output>{value}</output>
