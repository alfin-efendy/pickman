<script lang="ts">
  // An application that draws a control into the document of a frame, as it would into a second window.
  import { getAllContexts, mount, onDestroy, unmount, type ComponentProps } from "svelte"

  import Beside from "./beside.svelte"

  let props: ComponentProps<typeof Beside> = $props()

  const context = getAllContexts()
  let drawn: object | undefined

  function draw({ currentTarget }: Event) {
    const inside = (currentTarget as HTMLIFrameElement).contentDocument!
    for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
      inside.head.append(style.cloneNode(true))
    drawn = mount(Beside, { target: inside.body, props, context })
  }

  onDestroy(() => drawn && unmount(drawn))
</script>

<iframe title="Another document" srcdoc="<!doctype html><body></body>" onload={draw}></iframe>

<style>
  iframe {
    width: 400px;
    height: 200px;
    border: 0;
  }
</style>
