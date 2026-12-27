<script lang="ts">
  // A small application for theme.spec.ts, whose theme changes while it runs.
  import { Theme } from "@pickman/svelte/theme"
  import type { ComponentProps } from "svelte"

  import tokens from "../src/pages/tokens"
  import Parts from "./theme-trial-parts.svelte"

  type Settings = Omit<ComponentProps<typeof Theme>, "children">

  let settings = $state.raw<Settings>({})
  let parts = $state<Parts>()

  export const set = (change: Settings) => void (settings = { ...settings, ...change })
  export const move = (target: number) => parts?.move(target)
</script>

<Theme {...settings}>
  <Parts bind:this={parts} />
  {#each tokens as { name, component: Shown } (name)}
    <Shown />
  {/each}
</Theme>
