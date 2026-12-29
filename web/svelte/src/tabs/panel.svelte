<script lang="ts">
  // The panel of the chosen tab. It takes the focus itself only while nothing in it can.
  import type { Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"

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

  /** Before the scripts run, nobody knows what stands in it. */
  let isEmpty = $state(false)
  let isFocused = $state(false)
  let isLined = $state(false)
  /** What in it has the focus, also when it was just taken out of the page. */
  let inside: HTMLElement | undefined

  const FOCUSABLE =
    "a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]"

  const canTakeFocus = (element: HTMLElement) =>
    element.tabIndex >= 0 &&
    !element.matches(":disabled") &&
    element.checkVisibility({ visibilityProperty: true })

  const watches: Attachment<HTMLElement> = (panel) => {
    const look = () => {
      isEmpty = ![...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].some(canTakeFocus)
      if (!isEmpty || !inside || panel.contains(inside)) return
      // What had the focus is gone, and nothing else in here can take it.
      inside = undefined
      if ((panel.getRootNode() as Document | ShadowRoot).activeElement !== panel.ownerDocument.body) return
      panel.tabIndex = 0
      panel.focus({ preventScroll: true })
    }
    look()
    const changes = new MutationObserver(look)
    changes.observe(panel, { subtree: true, childList: true, attributes: true })
    return () => changes.disconnect()
  }

  function enter({ target, currentTarget }: FocusEvent & { currentTarget: HTMLElement }) {
    isFocused = target === currentTarget
    isLined = isFocused && currentTarget.matches(":focus-visible")
    inside = isFocused ? undefined : (target as HTMLElement)
  }

  function leave({ target }: FocusEvent) {
    isFocused = isLined = false
    // Some browsers tell so too of what is taken out of the page.
    queueMicrotask(() => {
      if (inside === target && inside?.isConnected) inside = undefined
    })
  }
</script>

<!-- While it has the focus itself, it keeps it when something comes that Tab leads to. -->
<div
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
  onfocusout={leave}
  onpointerdown={() => (isLined = false)}
  {@attach watches}
>
  {@render children?.()}
</div>
