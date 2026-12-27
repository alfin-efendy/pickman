<script lang="ts">
  // One example of a component, mounted from its file in design/gallery/, alone or in its fixture. The
  // page shows it before its steps and in the text size of the page: a picture shows the rest.
  import type { Example } from "../../../tools/contracts/types"
  import type { KitComponent } from "./components"
  import Mounted from "./mounted.svelte"

  let { of, example }: { of: KitComponent; example: Example } = $props()

  const component = $derived(example.fixture === undefined ? of.component : of.fixtures.get(example.fixture))
</script>

<!-- One that has a window of its own is no wider here, so that a long text is cut as it is there. -->
<div style:max-width={example.window && `${example.window.width}px`}>
  {#if component}
    <Mounted {component} contract={of.contract} options={example.with ?? {}} />
  {:else}
    <p>The fixture {example.fixture} is not written yet.</p>
  {/if}
</div>
