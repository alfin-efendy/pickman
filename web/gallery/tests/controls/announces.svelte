<script lang="ts">
  // What says a text by itself, as a Toast does.
  import { Button } from "@pickman/svelte/button"

  import { announce } from "../../../svelte/src/shared/announce"

  /** What each press says, one right after the other. */
  let { texts = [["Command removed"]] }: { texts?: string[][] } = $props()

  let next = 0
</script>

<Button
  label="Say it"
  onPress={() => texts[next++ % texts.length]!.forEach((text) => announce(text, "status"))}
/>
<Button label="Warn" data-part="other" onPress={() => announce("It failed", "alert")} />
