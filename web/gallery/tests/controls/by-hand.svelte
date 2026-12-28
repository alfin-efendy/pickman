<script lang="ts">
  // A form that an application builds without Svelte, with a Switch in it. It stands in a shadow root, or
  // it gets the Switch only when that is drawn already.
  import { Switch } from "@pickman/svelte/switch"
  import { flushSync, getAllContexts, mount, onDestroy, unmount } from "svelte"

  let { shadow = false }: { shadow?: boolean } = $props()

  const context = getAllContexts()
  let drawn: object | undefined

  function build(host: HTMLElement) {
    const root = shadow ? host.attachShadow({ mode: "open" }) : host
    const form = document.createElement("form")
    form.innerHTML = `<div></div><button type="reset">Reset</button>`
    root.append(form)
    const place = form.querySelector("div")!
    if (!shadow) place.remove()
    drawn = mount(Switch, { target: place, props: { label: "Reduce motion" }, context })
    if (shadow) return
    flushSync()
    form.prepend(place)
  }

  onDestroy(() => drawn && unmount(drawn))
</script>

<div {@attach build}></div>
