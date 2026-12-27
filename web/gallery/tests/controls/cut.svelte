<script lang="ts">
  // One line of text in a room that the test sets. A press asks whether it is cut.
  import { cutText } from "../../../svelte/src/shared/cut-text"

  type Props = { onOther?: (isCut: boolean) => void; text?: string; width?: number }

  let { onOther, text = "Black and white", width = 300 }: Props = $props()

  const cut = cutText(() => text)
</script>

<button type="button" style:width="{width}px" onclick={() => onOther?.(cut.isCut)}>
  <span data-part="label" {...cut.attributes}>{cut.text}</span>
</button>

<style>
  button {
    display: flex;
    padding: 0;
    border: 0;
  }
</style>
