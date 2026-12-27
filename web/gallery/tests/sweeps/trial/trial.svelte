<script lang="ts">
  // The component of a trial page: what a server renders of it, as HTML, and what it does once
  // JavaScript runs, as the text of a function that gets its element.
  type Props = { html?: string; start?: string; checked?: boolean }

  let { html = "", start, checked = false }: Props = $props()

  function begin(root: HTMLElement): (() => void) | undefined {
    if (start) return new Function("root", `return (${start})(root)`)(root)
  }
</script>

<div style="display: contents" {@attach begin}>{@html html}</div>
{#if checked}<i data-part="row">checked</i>{/if}
