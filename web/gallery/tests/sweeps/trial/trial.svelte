<script lang="ts">
  // The component of a trial page: what a server renders of it, as HTML, and what it does once
  // JavaScript runs, as the text of a function that gets its element.
  type Props = {
    html?: string
    start?: string
    checked?: boolean
    open?: boolean
    opens?: string
    nothing?: boolean
  }

  let { html = "", start, checked = false, open = $bindable(false), opens, nothing = false }: Props = $props()

  function run(code: string | undefined, root: HTMLElement): (() => void) | undefined {
    if (code) return new Function("root", `return (${code})(root)`)(root)
  }
  const begin = (root: HTMLElement) => run(start, root)
  const beginPanel = (panel: HTMLElement) => run(opens, panel)
</script>

<div style="display: contents" {@attach begin}>{@html html}</div>
{#if open && !nothing}<p data-part="panel" {@attach beginPanel}>open</p>{/if}
{#if checked}<i data-part="row">checked</i>{/if}
