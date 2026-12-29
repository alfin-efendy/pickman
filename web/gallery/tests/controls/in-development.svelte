<script lang="ts">
  // Three Buttons that show only an icon. The second one has none.
  import { Button } from "@pickman/svelte/button"
  import { Theme } from "@pickman/svelte/theme"
</script>

<Theme>
  <Button label="Show key" size="iconSm" icon="eye" />
  <Button label="More" size="icon" />
  <Button label="Close" size="iconLg">
    {#snippet icon()}<i>x</i>{/snippet}
  </Button>
  <Button label="Save changes" />
</Theme>
