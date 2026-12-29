<script lang="ts">
  import { getContext, type Snippet } from "svelte"

  let { children }: { children: Snippet } = $props()

  const register = getContext<(snippet: Snippet | undefined) => void>("pm-card-footer")
  $effect.pre(() => {
    register(children)
    return () => register(undefined)
  })
</script>
