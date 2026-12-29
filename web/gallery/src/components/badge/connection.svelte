<script lang="ts">
  import { Badge, type BadgeOptions } from "@pickman/svelte/badge"
  import { Button } from "@pickman/svelte/button"
  import { onDestroy } from "svelte"

  let start: BadgeOptions = $props()

  /** What the connection has changed since a press on the Button. */
  let now = $state.raw<Partial<BadgeOptions>>({})
  let timer: ReturnType<typeof setTimeout> | undefined

  function connect() {
    clearTimeout(timer)
    now = { label: "Connecting…", variant: "secondary", loading: true }
    timer = setTimeout(() => (now = { label: "Connected", variant: "success", loading: false }), 1500)
  }
  onDestroy(() => clearTimeout(timer))
</script>

<div>
  <span data-use="connect"><Button label="Connect" onPress={connect} /></span>
  <Badge {...start} {...now} />
</div>

<style>
  div {
    display: flex;
    align-items: center;
    gap: var(--pm-space-s12);
  }

  span {
    display: flex;
  }
</style>
