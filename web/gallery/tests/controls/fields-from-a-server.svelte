<script lang="ts">
  // What is as wide in a panel as that allows, each in an open Popover that a server renders.
  import FieldsInAPopover from "./fields-in-a-popover.svelte"
  import { FIELDS } from "./what-fills-a-panel"
</script>

{#each FIELDS as what, at (what)}
  <div data-what={what} style="position: absolute; top: {at * 40 - 150}px; left: 400px">
    <FieldsInAPopover {what} left="0px" />
  </div>
{/each}
