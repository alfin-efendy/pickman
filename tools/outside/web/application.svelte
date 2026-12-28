<script lang="ts">
  import { Button } from "@pickman/svelte/button"
  import { Switch } from "@pickman/svelte/switch"
  import { Theme } from "@pickman/svelte/theme"

  let notify = $state(false)
</script>

<Theme>
  <main>
    <Button label="Turn on" onPress={() => (notify = true)} />
    <Switch label="Notifications" bind:checked={notify} />
  </main>
</Theme>
