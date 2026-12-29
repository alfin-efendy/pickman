<script lang="ts">
  import "@pickman/svelte/fonts.css"

  import { Theme } from "@pickman/svelte/theme"
  import { untrack } from "svelte"

  import { accents, addressOf, type Choices } from "./choices"
  import Frame from "./frame.svelte"
  import { pages } from "./pages"

  let { name, choices: asked }: { name: string; choices: Choices } = $props()

  let choices = $state(untrack(() => ({ ...asked })))
  const page = $derived(pages.find((candidate) => candidate.name === name))

  // The address follows the switches, so a page that is loaded again is as it was.
  $effect(() => history.replaceState(history.state, "", addressOf(name, choices)))
</script>

<svelte:head>
  <title>{page ? `${page.title} – pickman` : "pickman"}</title>
</svelte:head>

<Theme mode={choices.mode} primary={accents[choices.accent].primary} motion={choices.motion}>
  <Frame {page} bind:choices missing={page || name === "" ? undefined : name} />
</Theme>

<style>
  :global(body) {
    margin: 0;
    background: var(--pm-color-background);
    color: var(--pm-color-foreground);
    font: var(--pm-text-body-weight) var(--pm-text-body-size) / var(--pm-text-body-line)
      var(--pm-text-body-family);
    letter-spacing: calc(var(--pm-text-body-tracking) * 1em);
  }
</style>
