<script lang="ts">
  // What stands in an entry of a row, and the pill behind it while the entry is chosen. At rest on the pill it
  // has the colour that belongs there. While the pill passes, it lies below the pill, and as much of it as
  // lies inside the pill is drawn once more over that, in the other colour. So a text changes its colour
  // exactly at the edge.
  //
  // An entry is a positioned element, and the row around it an `isolation: isolate`.
  import { untrack, type Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"

  import type { Transition } from "../behavior/spring"
  import { moving } from "../theme/moving"
  import type { Gliding } from "./glide.svelte"

  type Props = {
    value: string
    isChosen: boolean
    /** The one pill of a row with one choice. Without it, the entry has a pill of its own. */
    glide?: Gliding | undefined
    /** How a pill of its own comes and goes. */
    fades?: Transition | undefined
    /** The entry is dimmed. While the pill passes it does not do so as a whole. */
    isDimmed: boolean
    /** The classes of `look.css`. Without that of the pill, nothing but the content is drawn. */
    pillClass: string | undefined
    textClass: string
    /** What stands in the entry. */
    children: Snippet
  }

  let { value, isChosen, glide, fades, isDimmed, pillClass, textClass, children }: Props = $props()

  const own = moving(
    untrack(() => Number(isChosen)),
    "look",
  )
  $effect(() => {
    if (fades) own.to(Number(isChosen), fades)
  })

  const hasPill = $derived(pillClass !== undefined && (isChosen || (glide === undefined && own.value > 0)))
  const opacity = $derived(glide ? glide.first : own.value)
  /** Where the pill is in this entry while it passes. */
  const at = $derived(pillClass === undefined ? undefined : glide?.from(value))
  const isPassed = $derived(at !== undefined && at.left + at.width > 0 && at.right + at.width > 0)
  const isDrawnTwice = $derived(at ? isPassed : hasPill && opacity < 1)
  const rests = $derived(hasPill && isChosen && !at && opacity === 1)

  let content: HTMLElement

  /**
   * Draws the content once more, as it looks now. An icon of the application is a component with a state of its
   * own, so nobody mounts it a second time. An id stands once on a page: what refers to one in here finds it in
   * the content itself.
   */
  function drawing(node: Node): Node {
    if (!(node instanceof Element)) return node.cloneNode()
    // Cloning even a detached custom element runs its constructor. Take only its drawing instead.
    const custom = node instanceof HTMLElement && (node.localName.includes("-") || node.hasAttribute("is"))
    const drawn = custom || node.shadowRoot ? document.createElement("span") : (node.cloneNode() as Element)
    if (node.shadowRoot) {
      const root = drawn.attachShadow({ mode: "open" })
      root.append(...[...node.shadowRoot.childNodes].map(drawing))
    }
    // Within a shadow root the ids belong to that root alone, as do the references to them.
    if (node.getRootNode() === content.getRootNode()) drawn.removeAttribute("id")
    for (const name of drawn.getAttributeNames())
      if (name === "data-part" || name === "name" || name.startsWith("on")) drawn.removeAttribute(name)
    if (node instanceof HTMLCanvasElement && node.width && node.height)
      (drawn as HTMLCanvasElement).getContext("2d")?.drawImage(node, 0, 0)
    drawn.append(...[...node.childNodes].map(drawing))
    return drawn
  }

  const draws: Attachment = (copy) => {
    const refresh = () => copy.replaceChildren(...[...content.childNodes].map(drawing))
    refresh()
    const changes = new MutationObserver(refresh)
    changes.observe(content, { subtree: true, childList: true, characterData: true, attributes: true })
    return () => changes.disconnect()
  }
</script>

<span
  bind:this={content}
  data-part={rests ? `chosenText/${value}` : undefined}
  class={["content", rests && ["rests", textClass], { dimmed: isDimmed && at }]}
>
  {@render children()}
</span>
{#if hasPill}
  <span
    data-part={glide ? "pill" : `pill/${value}`}
    class={["pill", pillClass]}
    aria-hidden="true"
    style:left={at && `${at.left}px`}
    style:right={at && "auto"}
    style:width={at && `${at.width}px`}
    style:opacity={opacity === 1 ? undefined : opacity}
  ></span>
{/if}
{#if isDrawnTwice}
  <span
    data-part="chosenText/{value}"
    class={["copy", textClass]}
    aria-hidden="true"
    inert
    style:clip-path={at && `inset(0px ${at.right}px 0px ${at.left}px round var(--pm-radius-full))`}
    style:opacity={at && isDimmed ? "var(--pm-opacity-disabled)" : opacity === 1 ? undefined : opacity}
    {@attach draws}
  ></span>
{/if}

<style>
  @layer pickman {
    .content {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: inherit;
    }

    .content.dimmed {
      opacity: var(--pm-opacity-disabled);
    }

    .pill,
    .copy {
      position: absolute;
      inset: 0;
      pointer-events: none;
    }

    .pill {
      z-index: 1;
    }

    .content.rests {
      position: relative;
      z-index: 2;
    }

    .copy {
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: center;
      padding-inline: inherit;
      gap: inherit;
    }
  }
</style>
