<script lang="ts">
  // A component in a shadow root that an application builds without Svelte, or in one that stands in another.
  // A closed root is known only to whoever made it, so the window has it for the test.
  import { getAllContexts, mount, onDestroy, unmount, type Component } from "svelte"

  type Props = {
    component: Component<any>
    props?: Record<string, unknown>
    mode?: ShadowRootMode
    depth?: 1 | 2
  }

  let { component, props = {}, mode = "open", depth = 1 }: Props = $props()

  const context = getAllContexts()
  let drawn: object | undefined
  /** Each root reads its stylesheets anew. */
  const looks: Promise<unknown>[] = []

  function rootIn(place: Node): ShadowRoot {
    const host = document.createElement("section")
    host.style.cssText = "display: block; padding-bottom: 40px"
    place.appendChild(host)
    const root = host.attachShadow({ mode })
    for (const style of document.querySelectorAll("link[rel=stylesheet], style"))
      root.append(style.cloneNode(true))
    const waits = [...root.querySelectorAll("link")].map(
      (link) => new Promise((next) => (link.onload = next)),
    )
    looks.push(...waits)
    return root
  }

  /** Whoever builds a root waits for its stylesheets, as a page does for its own. */
  async function fill(root: ShadowRoot) {
    await Promise.all(looks)
    drawn = mount(component, { target: root, props, context })
  }

  function build(place: HTMLElement) {
    let root = rootIn(place)
    if (depth === 2) root = rootIn(root)
    Object.assign(window, { root, isFilled: fill(root) })
  }

  onDestroy(() => drawn && unmount(drawn))
</script>

<div {@attach build}></div>
