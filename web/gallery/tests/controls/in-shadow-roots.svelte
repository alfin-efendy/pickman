<script lang="ts">
  // Two elements that an application builds without Svelte, each with a control in a shadow root of its own.
  import { Button } from "@pickman/svelte/button"
  import { getAllContexts, mount, onDestroy, unmount } from "svelte"

  import TextsInAForm from "./texts-in-a-form.svelte"

  type Props = { mode?: ShadowRootMode; forms?: boolean; onPress?: () => void }
  let { mode = "open", forms = false, onPress }: Props = $props()

  const context = getAllContexts()
  const drawn: object[] = []

  function build(host: HTMLElement) {
    const root = host.attachShadow({ mode })
    for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
      root.append(style.cloneNode(true))
    if (forms) {
      drawn.push(mount(TextsInAForm, { target: root, props: {}, context }))
      return
    }
    drawn.push(mount(Button, { target: root, props: { label: "Save changes", onPress }, context }))
    // A closed root is known only to whoever made it.
    Object.assign(host, { control: root.querySelector("[data-pressable]") })
  }

  onDestroy(() => drawn.forEach((one) => unmount(one)))
</script>

<section>
  <div id="first" {@attach build}></div>
  <div id="second" {@attach build}></div>
</section>
