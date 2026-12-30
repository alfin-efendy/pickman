<script lang="ts">
  // The frame of a text field: its line and its ring in every state, its width, and the movement when an error
  // appears. It draws no element itself: `children` gets what the frame needs, for the element that is it.
  //
  //   <TextFrame look="pm-input-control" motion={…} ownWidth={…} padding="…" {isFocused} {isInvalid} {isOff} style={rest.style}>
  //     {#snippet children(frame)}<input {...rest} {...frame} class="pm-input pm-input-control" />{/snippet}
  //   </TextFrame>
  //
  // The look comes from the class of that element: `look.css` reads the states that the frame writes.
  import "./text-frame.css"

  import { untrack, type Snippet } from "svelte"
  import { createAttachmentKey, type Attachment } from "svelte/attachments"
  import type { HTMLAttributes } from "svelte/elements"
  import { on } from "svelte/events"

  import type { Timed } from "../behavior/spring"
  import { moving } from "../theme/moving"
  import { asIf } from "./as-if"
  import { fade } from "./fade"
  import { fieldScope } from "./field-scope"
  import { growsByItself } from "./field-sizing"

  type Props = {
    /** The class that brings the look. Its variables hold the colour and the width of the line. */
    look: string
    /** The movements of its contract, from `look.ts`. */
    motion: {
      readonly x: { readonly values: readonly number[]; readonly transition: Timed }
      readonly line: { readonly transition: Timed }
      readonly ring: { readonly transition: Timed }
    }
    /** How wide it is where its parent sets no limit, in px. */
    ownWidth: number
    /** The padding of its look at both sides together, as CSS, such as `2 * var(--pm-space-s16)`. */
    padding: string
    /** Whether it shows the focus line. In a group that is the focus of the Input alone. */
    isFocused?: boolean | undefined
    /** Whether it has an error, of its own or of a Field. The frame moves when this becomes true. */
    isInvalid?: boolean | undefined
    /**
     * Whose error that is, where this may change: the Input in a group. Another one does not go on with the movement
     * of the one before, and stands still with the error that it starts with.
     */
    source?: unknown
    /** Whether it is disabled, by itself or by a Field. A Field dims all that stands in it, so the frame does not. */
    isOff?: boolean | undefined
    /** What the application gives the element. `frame.style` holds it too. */
    style?: string | null | undefined
    /** `frame` goes behind the attributes of the application. */
    children: Snippet<[frame: HTMLAttributes<HTMLElement>]>
  }

  let {
    look,
    motion,
    ownWidth,
    padding,
    isFocused = false,
    isInvalid = false,
    source,
    isOff = false,
    style,
    children,
  }: Props = $props()

  const field = fieldScope()

  let isHovered = $state(false)

  /** How much of its way through the places it has gone. */
  const way = moving(1, "place")
  const x = $derived.by(() => {
    const { values } = motion.x
    const at = way.value * (values.length - 1)
    const last = Math.min(Math.floor(at), values.length - 2)
    const [from = 0, to = 0] = values.slice(last)
    return from + (to - from) * (at - last)
  })

  let before = untrack(() => ({ source, isInvalid }))
  $effect(() => {
    if (source !== before.source) way.jump(1)
    else if (isInvalid && !before.isInvalid) {
      way.jump(0)
      way.to(1, motion.x.transition)
    }
    before = { source, isInvalid }
  })

  /** What the width that the browser gives the element by itself lacks of `ownWidth`, in px. */
  let lacks = $state(0)
  /** Firefox without `field-sizing` gives a text field the width of 20 letters, whatever a stylesheet says. */
  const keepsOwnWidth: Attachment<HTMLElement> = (element) => {
    if (!element.matches("input, textarea")) return
    const itself = { width: "max-content", "min-width": "0", "max-width": "none", flex: "none" }
    const measure = () => {
      // While nobody sees it, it has none.
      const width = () => parseFloat(getComputedStyle(element).width) || ownWidth
      lacks = growsByItself(element) ? 0 : ownWidth - asIf(element, itself, width)
    }
    untrack(measure)
    // Other letters give it another width, wherever that counts, and so does an application that switches it off.
    let asked: number | undefined
    const sizes = new ResizeObserver(() => {
      asked ??= requestAnimationFrame(() => {
        asked = undefined
        measure()
      })
    })
    sizes.observe(element)
    return () => {
      sizes.disconnect()
      if (asked !== undefined) cancelAnimationFrame(asked)
    }
  }

  const listens: Attachment<HTMLElement> = (element) => {
    const page = element.ownerDocument
    const enter = ({ pointerType, target }: PointerEvent) => {
      if (pointerType === "touch") return
      // A panel on a Button of a group stands in the frame, but one sees it above the page.
      const above = (target as Element).closest("[popover]")
      isHovered = !above || !element.contains(above)
    }

    // On a page from a server the mouse may have been there first. A finger leaves a hover behind that is none.
    const mayBeTouch = "(hover: none), (any-pointer: coarse)"
    isHovered = element.matches(":hover") && !page.defaultView!.matchMedia(mayBeTouch).matches
    // From now on the attribute says when the focus line shows, and no more the browser.
    element.dataset["listens"] = ""

    // What is taken out or disabled under the mouse is not told that the mouse has left.
    $effect(() => {
      if (!isHovered) return
      return on(page, "pointermove", () => void (isHovered = element.matches(":hover")), { capture: true })
    })

    const ends = [
      on(element, "pointerenter", enter),
      on(element, "pointermove", enter),
      on(element, "pointerleave", () => void (isHovered = false)),
    ]
    return () => ends.forEach((end) => end())
  }
  const [listening, keeping] = [createAttachmentKey(), createAttachmentKey()]

  const frame = $derived({
    "data-text-frame": "",
    "data-state-hover": (isHovered && !isOff) || undefined,
    "data-state-focus": (isFocused && !isOff) || undefined,
    "data-state-error": isInvalid || undefined,
    "data-state-disabled": (isOff && !field.disabled) || undefined,
    // What the application says comes last, so an element that it has moved stays there.
    style: [
      `--pm-text-frame-own-width: ${ownWidth}px`,
      `--pm-text-frame-padding: calc(${padding})`,
      `--pm-text-frame-line: var(--${look}-line)`,
      `--pm-text-frame-line-width: var(--${look}-line-width)`,
      `--pm-text-frame-line-fade: ${fade(motion.line.transition)}`,
      `--pm-text-frame-ring-fade: ${fade(motion.ring.transition)}`,
      lacks !== 0 && `--pm-text-frame-lacks: ${lacks}px`,
      x !== 0 && `translate: ${x}px`,
      style,
    ]
      .filter(Boolean)
      .join("; "),
    [listening]: listens,
    [keeping]: keepsOwnWidth,
  })
</script>

{@render children(frame)}
