<script lang="ts">
  // Tabs with two panels, of which an application says what stands in each.
  import { Tabs } from "@pickman/svelte/tabs"

  type Inside = "text" | "button" | "two" | "disabled" | "inert" | "hidden"
  type Props = {
    value?: string
    one?: Inside
    two?: Inside
    modal?: boolean
    onPress?: (value: unknown) => void
  }

  let { value = "one", one = "button", two = "button", modal = false, onPress }: Props = $props()
</script>

{#snippet inside(what: Inside, name: string)}
  {#if what === "text"}
    Nothing yet.
  {:else}
    <div inert={what === "inert"} hidden={what === "hidden"}>
      <button data-part="{name}/first" disabled={what === "disabled"}>First</button>
      {#if what === "two"}<button data-part="{name}/second">Second</button>{/if}
    </div>
  {/if}
{/snippet}
{#snippet first()}{@render inside(one, "one")}{/snippet}
{#snippet second()}{@render inside(two, "two")}{/snippet}

{#snippet controls()}
  <button data-part="reset">Before</button>
  <Tabs
    label="Panels"
    items={[
      { value: "one", label: "One", content: first },
      { value: "two", label: "Two", content: second },
    ]}
    {value}
    onValueChange={onPress}
  />
  <button data-part="after">After</button>
{/snippet}

{#if modal}<dialog>{@render controls()}</dialog>{:else}{@render controls()}{/if}
