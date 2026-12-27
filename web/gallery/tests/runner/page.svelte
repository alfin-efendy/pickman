<script lang="ts">
  import "@pickman/svelte/fonts.css"

  import { Theme } from "@pickman/svelte/theme"
  import type { ComponentProps } from "svelte"

  import Mounted from "../../src/mounted.svelte"

  type Props = ComponentProps<typeof Mounted> & { theme?: Omit<ComponentProps<typeof Theme>, "children"> }

  let { theme, ...scene }: Props = $props()

  let mounted: ReturnType<typeof Mounted> | undefined

  export const set: NonNullable<typeof mounted>["set"] = (changes) => mounted?.set(changes)
  export const current: NonNullable<typeof mounted>["current"] = () => mounted?.current() ?? {}
</script>

<Theme {...theme}>
  <Mounted bind:this={mounted} {...scene} />
</Theme>

<style>
  /* A column of 720 in the middle of the window, with 16 at its sides in a narrow one. There is room
     around the component for what it opens. */
  :global(body) {
    box-sizing: border-box;
    max-width: 752px;
    min-height: 100vh;
    margin: 0 auto;
    padding: 0 16px;
    align-content: center;
    background: var(--pm-color-background);
    color: var(--pm-color-foreground);
    font: var(--pm-text-body-weight) var(--pm-text-body-size) / var(--pm-text-body-line)
      var(--pm-text-body-family);
    letter-spacing: calc(var(--pm-text-body-tracking) * 1em);
  }
</style>
