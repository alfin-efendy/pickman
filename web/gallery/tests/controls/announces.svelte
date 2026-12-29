<script lang="ts">
  // What says a text by itself, as a Toast does.
  import { Button } from "@pickman/svelte/button"

  import { announce } from "../../../svelte/src/shared/announce"

  let { texts = ["Command removed"] }: { texts?: string[] } = $props()

  let next = 0
</script>

<Button label="Say it" onPress={() => announce(texts[next++ % texts.length]!, "status")} />
<Button label="Warn" data-part="other" onPress={() => announce("It failed", "alert")} />
