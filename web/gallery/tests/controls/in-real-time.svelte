<script lang="ts">
  import { Theme } from "@pickman/svelte/theme"
  import { untrack, type Component } from "svelte"

  type Options = Record<string, unknown>

  let { component: Shown, options: start }: { component: Component<Options>; options: Options } = $props()

  let options = $state.raw(untrack(() => start))
  export function set(changes: Options): void {
    options = { ...options, ...changes }
  }
</script>

<Theme><Shown {...options} /></Theme>
