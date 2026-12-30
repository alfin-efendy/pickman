<script lang="ts">
  // The place of the Buttons in a group: nothing of the Field is meant for them but that they are disabled with
  // the Input. They do not dim themselves then, because the group dims all that stands in it.
  import type { Snippet } from "svelte"

  import { setFieldScope } from "../../../svelte/src/shared/field-scope"

  let { isOff, children }: { isOff: boolean; children: Snippet } = $props()

  setFieldScope({
    get disabled() {
      return isOff
    },
  })
</script>

{@render children()}
