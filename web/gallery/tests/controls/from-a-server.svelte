<script lang="ts">
  // Controls that a server renders, and that the scripts of the page take over later.
  import { Button } from "@pickman/svelte/button"
  import { Switch } from "@pickman/svelte/switch"
  import { Theme } from "@pickman/svelte/theme"
</script>

<Theme>
  <p><Button id="button" label="Save changes" /></p>
  <p><Button id="link" label="Help" href="#help" /></p>
  <p><Switch id="switch" label="Reduce motion" /></p>
</Theme>
