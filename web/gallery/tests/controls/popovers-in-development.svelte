<script lang="ts">
  // What an application can do wrong with a Popover, each once.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { Theme } from "@pickman/svelte/theme"
</script>

<Theme>
  <Popover label="Alone"><PopoverContent>Inside</PopoverContent></Popover>
  <Popover label="A text">
    <PopoverTrigger>Settings</PopoverTrigger>
    <PopoverContent>Inside</PopoverContent>
  </Popover>
  <!-- Nothing is wrong with this one. -->
  <Popover label="Right">
    <PopoverTrigger><Button label="Settings" /></PopoverTrigger>
    <PopoverContent>Inside</PopoverContent>
  </Popover>
</Theme>
