<script lang="ts" module>
  /** How often it was mounted on this page. */
  const mounts = { count: 0 }
  Object.assign(globalThis, { drawingMounts: mounts })
</script>

<script lang="ts">
  // An icon that is a component of the application, with an id of its own to which it refers.
  import { onMount } from "svelte"

  const id = $props.id()
  onMount(() => void mounts.count++)
</script>

<svg viewBox="0 0 16 16" data-own="drawing">
  <defs><rect id="{id}-square" width="16" height="16" /></defs>
  <use href="#{id}-square" fill="currentColor" />
</svg>
