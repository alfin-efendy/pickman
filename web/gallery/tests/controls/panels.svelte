<script lang="ts">
  // Tabs with two panels, of which an application says what stands in each.
  // Safari passes by a button on Tab, unless it has a tabindex.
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
      <button data-part="{name}/first" tabindex="0" disabled={what === "disabled"}>First</button>
      {#if what === "two"}<button data-part="{name}/second" tabindex="0">Second</button>{/if}
    </div>
  {/if}
{/snippet}
{#snippet first()}{@render inside(one, "one")}{/snippet}
{#snippet second()}{@render inside(two, "two")}{/snippet}

{#snippet controls()}
  <button data-part="reset" tabindex="0">Before</button>
  <Tabs
    label="Panels"
    items={[
      { value: "one", label: "One", content: first },
      { value: "two", label: "Two", content: second },
    ]}
    {value}
    onValueChange={onPress}
  />
  <button data-part="after" tabindex="0">After</button>
{/snippet}

{#if modal}<dialog>{@render controls()}</dialog>{:else}{@render controls()}{/if}
