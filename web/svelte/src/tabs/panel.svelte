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
  let isLined = $state(false)

  const FOCUSABLE =
    "a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]"

  const canTakeFocus = (element: HTMLElement) =>
    element.tabIndex >= 0 &&
    !element.matches(":disabled") &&
    element.checkVisibility({ visibilityProperty: true })

  const watches: Attachment<HTMLElement> = (panel) => {
    const look = () => (isEmpty = ![...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].some(canTakeFocus))
    look()
    const changes = new MutationObserver(look)
    changes.observe(panel, { subtree: true, childList: true, attributes: true })
    return () => changes.disconnect()
  }
</script>

<div
  {id}
  data-part="panel/{value}"
  class="pm-tabs-panel panel"
  role="tabpanel"
  tabindex={isEmpty ? 0 : undefined}
  data-state-focus={isLined || undefined}
  aria-labelledby={tab}
  style:opacity={opacity.value === 1 ? undefined : opacity.value}
  style:transform={y.value === 0 ? undefined : `translateY(${y.value}px)`}
  onfocus={({ currentTarget }) => (isLined = currentTarget.matches(":focus-visible"))}
  onblur={() => (isLined = false)}
  onpointerdown={() => (isLined = false)}
  {@attach watches}
>
  {@render children?.()}
</div>
