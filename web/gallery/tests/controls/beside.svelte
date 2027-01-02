<script lang="ts">
  // A control with something of the application on each of its four sides, and no gap between them.
  import { Button } from "@pickman/svelte/button"
  import { Switch } from "@pickman/svelte/switch"

  import Small from "./small.svelte"

  type Props = {
    onPress?: () => void
    onOther?: (side: string) => void
    kind?: "button" | "switch" | "small"
    beside?: "button" | "link" | "checkbox" | "text" | "nothing"
  }

  let { onPress, onOther, kind = "small", beside = "button" }: Props = $props()
</script>

{#snippet other(side: string)}
  {#if beside === "button"}
    <button type="button" id={side} onclick={() => onOther?.(side)}>{side}</button>
  {:else if beside === "link"}
    <a href="#{side}" id={side} onclick={() => onOther?.(side)}>{side}</a>
  {:else if beside === "checkbox"}
    <input type="checkbox" id={side} aria-label={side} onchange={() => onOther?.(side)} />
  {:else if beside === "text"}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <span id={side} onclick={() => onOther?.(side)}>{side}</span>
  {/if}
{/snippet}

<div class="column">
  {@render other("above")}
  <div class="row">
    {@render other("before")}
    {#if kind === "button"}
      <Button label="Delete" size="sm" {onPress} />
    {:else if kind === "switch"}
      <Switch label="Reduce motion" onCheckedChange={() => onPress?.()} />
    {:else}
      <Small {onPress} />
    {/if}
    {@render other("behind")}
  </div>
  {@render other("below")}
</div>

<style>
  .column {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .row {
    display: flex;
    align-items: center;
  }

  button,
  a,
  input,
  span {
    display: block;
    width: 80px;
    height: 32px;
    margin: 0;
  }

  /* Safari on a Mac gives a button of the system a smallest height of its own. */
  button {
    appearance: none;
  }

  /* As low as the control, so that something lies on each of its sides. */
  .row > :is(button, a, input, span) {
    height: 12px;
    font-size: 8px;
    line-height: 12px;
  }
</style>
