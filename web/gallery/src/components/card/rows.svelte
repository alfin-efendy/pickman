<script lang="ts">
  // The two rows that stand in the content of a Card, drawn by the gallery itself.
  import { Switch } from "@pickman/svelte/switch"

  import { textStyle } from "../../text-style"

  let answer = $state(true)
  let ends = $state(false)
</script>

{#snippet texts(title: string, description: string)}
  <div class="texts">
    <div style={textStyle("label")}>{title}</div>
    <div class="muted" style={textStyle("caption")}>{description}</div>
  </div>
{/snippet}

<div class="row">
  {@render texts("When the agent needs an answer", "With a sound, also while the app is hidden.")}
  <div data-use="answer"><Switch label="When the agent needs an answer" bind:checked={answer} /></div>
</div>
<div class="row">
  {@render texts("When a session ends", "Only if it ran longer than 5 minutes.")}
  <div data-use="ends"><Switch label="When a session ends" bind:checked={ends} /></div>
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--pm-space-s16);
  }

  .texts {
    flex: 1;
    min-width: 0;
    color: var(--pm-color-foreground);
  }

  .muted {
    margin-top: var(--pm-space-s2);
    color: var(--pm-color-muted-foreground);
  }

  [data-use] {
    display: flex;
  }
</style>
