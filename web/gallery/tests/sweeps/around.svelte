<script lang="ts">
  // What the gallery puts around its pages: the list of them all, or the frame of a page that is given.
  import { readChoices } from "../../src/choices"
  import Frame from "../../src/frame.svelte"
  import type { Page } from "../../src/pages"

  let { page }: { page?: Page } = $props()

  let choices = $state(readChoices(new URLSearchParams()))
</script>

<Frame {page} bind:choices missing={undefined} />
