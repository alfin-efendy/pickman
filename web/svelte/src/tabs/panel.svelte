<script lang="ts">
  // The panel of the chosen tab. It takes the focus itself only while nothing in it can. It stays when
  // another tab is chosen, with another content.
  import type { Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"

  import { canHaveFocus, keepsFocus } from "../shared/keep-focus"
  import type { Moving } from "../theme/moving"

  type Props = {
    id: string
    /** The id of its tab. */
    tab: string
    value: string
    opacity: Moving
    y: Moving
    children?: Snippet | undefined
  }

  let { id, tab, value, opacity, y, children }: Props = $props()

  let panel: HTMLElement
  /** Before the scripts run, nobody knows what stands in it. */
  let isEmpty = $state(false)
  let isFocused = $state(false)
  let isLined = $state(false)

  const FOCUSABLE =
    "a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]"

  /** The first thing in it that Tab goes to. */
  const first = () =>
    [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].find((one) => one.tabIndex >= 0 && canHaveFocus(one))

  const watches: Attachment<HTMLElement> = (panel) => {
    const look = () => (isEmpty = first() === undefined)
    look()
    const changes = new MutationObserver(look)
    const visibility = ["open", "hidden", "inert", "style", "class", "disabled"]
    changes.observe(panel, {
      subtree: true,
      childList: true,
      attributeFilter: [...visibility, "tabindex", "href", "contenteditable", "controls", "type"],
    })
    // The whole panel may have started out of sight, as in a closed dialog.
    for (let at = panel.parentElement; at; at = at.parentElement)
      changes.observe(at, { attributeFilter: visibility })
    return () => changes.disconnect()
  }

  /** What had the focus in here can have it no more. */
  function instead(): HTMLElement {
    const next = first()
    if (!next) panel.tabIndex = 0
    return next ?? panel
  }

  function enter({ target }: FocusEvent) {
    isFocused = target === panel
    isLined = isFocused && panel.matches(":focus-visible")
  }
</script>

<!-- While it has the focus itself, it keeps it when something comes that Tab leads to. -->
<div
  bind:this={panel}
  {id}
  data-part="panel/{value}"
  class="pm-tabs-panel"
  role="tabpanel"
  tabindex={isEmpty ? 0 : isFocused ? -1 : undefined}
  data-state-focus={isLined || undefined}
  aria-labelledby={tab}
  style:opacity={opacity.value === 1 ? undefined : opacity.value}
  style:transform={y.value === 0 ? undefined : `translateY(${y.value}px)`}
  onfocusin={enter}
  onfocusout={() => (isFocused = isLined = false)}
  onpointerdown={() => (isLined = false)}
  {@attach watches}
  {@attach keepsFocus(instead)}
>
  {#key value}{@render children?.()}{/key}
</div>
