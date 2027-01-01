<script lang="ts">
  import "./look.css"

  import { untrack, type Snippet } from "svelte"
  import type { Attachment } from "svelte/attachments"
  import type { HTMLAttributes } from "svelte/elements"
  import { on } from "svelte/events"

  import type { Contents as Found } from "../shared/content-scope"
  import Contents from "../shared/contents.svelte"
  import { cutText, type CutText } from "../shared/cut-text"
  import GroupedInput from "../shared/grouped-input.svelte"
  import { heldPress, isOff, nameOf, ownIdOf, type Target } from "../shared/held-press"
  import type { InputInGroup } from "../shared/input-group-scope"
  import { focusedAround } from "../shared/keep-focus"
  import type { Props, Rest } from "../shared/rest"
  import { standsIn } from "../shared/roots"
  import { inRem } from "../shared/text-field.svelte"
  import TextFrame from "../shared/text-frame.svelte"
  import Icon from "../theme/icon.svelte"
  import { iconGrid, type IconName } from "../tokens/icons"
  import Buttons from "./buttons.svelte"
  import { inputGroupMotion, inputGroupNumbers, type InputGroupOptions } from "./look"

  let { start, end, startIcon, endIcon, children: inside, ...rest }: Props<InputGroupOptions> = $props()

  const { frameX: x, frameLine: line, frameRing: ring } = inputGroupMotion

  const uid = $props.id()
  let input = $state.raw<InputInGroup>()
  let found = $state.raw<Found>()
  let place: HTMLElement
  /** How many Buttons stand at each end, once that is known. */
  let first = $state<number>()
  let last = $state<number>()

  /** A text without a letter counts as none. */
  const shown = (text: string | undefined) => (text?.trim() ? text : undefined)
  const before = $derived(shown(start))
  const behind = $derived(shown(end))
  const cutBefore = cutText(() => before ?? "", true)
  const cutBehind = cutText(() => behind ?? "", true)
  const description = $derived(
    [before && `${uid}-start`, behind && `${uid}-end`].filter(Boolean).join(" ") || undefined,
  )

  const [near, apart] = ["var(--pm-space-s4)", "var(--pm-space-s8)"]

  /**
   * One end: how many Buttons stand there, what its icon and its gaps take beside the text and the Input, and what
   * the gaps of the Buttons take. A server finds the Buttons only when it draws the group once more, and works out
   * no `$derived` again then, so this is a function.
   */
  function endOf(count: number, hasIcon: boolean, hasText: boolean) {
    const isBare = !hasIcon && !hasText
    const fixed = [
      hasIcon && "var(--pm-input-group-icon)",
      hasIcon && hasText && (count > 0 ? near : apart),
      !isBare && apart,
    ].filter(Boolean)
    return {
      isBare,
      fixed: fixed.join(" + ") || "0px",
      gaps: `${count} * ${near} + ${count > 0 && isBare ? near : "0px"}`,
      padding: count > 0 ? near : "var(--pm-space-s16)",
    }
  }
  const countOf = (name: string, count: number | undefined) => (found?.[name] ? (count ?? 1) : 0)
  const ends = () => {
    const [atStart, atEnd] = [countOf("startButtons", first), countOf("endButtons", last)]
    return {
      hasStartButtons: atStart > 0,
      hasEndButtons: atEnd > 0,
      start: endOf(atStart, startIcon !== undefined, before !== undefined),
      end: endOf(atEnd, endIcon !== undefined, behind !== undefined),
    }
  }

  // Before the scripts, a Button may have got the focus. One that stands before the Input is drawn anew when they take
  // the page over, because only what comes behind it says that it is there. Its successor has the focus then.
  let lost = typeof document === "undefined" ? undefined : heldBefore()
  function heldBefore() {
    const button = document.activeElement
    const holder = button?.closest("[data-buttons]")
    if (!button || !holder) return undefined
    const at = [...holder.querySelectorAll("*")].indexOf(button)
    return { at, frame: holder.parentElement!, isLined: button.matches(":focus-visible") }
  }
  $effect(() => {
    if (!lost || !found?.["startButtons"]) return
    const { at, frame, isLined } = lost
    lost = undefined
    if (frame !== place.closest(".pm-input-group") || focusedAround(place)) return
    const button = frame.querySelector(":scope > [data-buttons]")?.querySelectorAll<HTMLElement>("*")[at]
    button?.focus({ preventScroll: true, focusVisible: isLined } as FocusOptions)
  })

  // Not every browser tells when the Input with the focus is replaced, moved or disabled, but the Input finds it out.
  let look = () => {}
  $effect(() => {
    void input?.isFocused
    untrack(() => look())
  })

  /** A press on what is no control of the group is one on its Input, which keeps the focus that it has. */
  const leads: Attachment<HTMLElement> = (frame) => {
    const isInButtons = (at: Element) => {
      const holder = at.closest("[data-buttons]")
      return holder !== null && frame.contains(holder)
    }

    const isCut = () => frame.scrollWidth > frame.clientWidth

    /**
     * The row at its start. A frame that does not scroll keeps where it was, and would go there with the next focus. A
     * row that has room is left alone: a new layout is not always for nothing, as WebKit moves things of the page with it.
     */
    function goBack() {
      delete frame.dataset["showsInput"]
      if (!isCut()) return
      frame.dataset["stays"] = ""
      frame.scrollLeft = 0
      delete frame.dataset["stays"]
    }

    /**
     * A browser scrolls to what is out of sight, and is content with a piece of it. A key wants to see all of a Button,
     * and whoever is in the Input wants to see that. For the Input the frame scrolls only where the row has no room. A
     * Button that a pointer has pressed stays where it is, unless nothing at all of it can be seen.
     */
    function showAll(control: Element) {
      if (isHeld || !control.matches(":focus:not(:disabled)")) return
      const isInput = !isInButtons(control)
      if (isInput) goBack()
      const [room, own] = [frame.getBoundingClientRect(), control.getBoundingClientRect()]
      if (isInput) {
        if (room.left <= own.left && own.right <= room.right) return
        frame.dataset["showsInput"] = ""
      } else if (!control.matches(":focus-visible") && room.left < own.right && own.left < room.right) return
      const scale = room.width / frame.offsetWidth || 1
      const apart = parseFloat(getComputedStyle(frame).scrollPaddingLeft)
      const before = (room.left - own.left) / scale + apart
      const behind = (own.right - room.right) / scale + apart
      if (before > 0) frame.scrollLeft -= before
      else if (behind > 0) frame.scrollLeft += behind
    }

    // The frame can get another width, or other Buttons may come, without another focus event.
    let observers: { disconnect(): void }[] = []
    function follow(focused: Element | null) {
      const control = focused?.matches(":focus:not(:disabled)") && standsIn(frame, focused) ? focused : null
      if (!control || isInButtons(control)) delete frame.dataset["showsInput"]
      // Under a press the row stands still. Its end looks again.
      if (isHeld) return
      observers.forEach((one) => one.disconnect())
      observers = []
      // The stylesheet lets the row move for a Button, and for what stands in a panel on one. When the window loses the
      // focus, that keeps it for when the window is back.
      if (!focused || !isInButtons(focused)) goBack()
      if (!control) return
      const show = () => showAll(control)
      show()
      const sight = new IntersectionObserver(show, { root: frame, threshold: 1 })
      sight.observe(control)
      observers.push(sight)
      if (isInButtons(control)) return
      const sizes = new ResizeObserver(show)
      sizes.observe(frame)
      sizes.observe(control)
      observers.push(sizes)
    }

    /** While a pointer holds anything, the row stays where it is, whatever becomes of the focus. */
    let isHeld = false
    function hear(next: boolean) {
      if (next && isCut()) {
        const { scrollLeft } = frame
        frame.dataset["stays"] = ""
        frame.scrollLeft = scrollLeft
      }
      isHeld = next
      if (isHeld) return
      delete frame.dataset["stays"]
      look()
    }

    /** The texts, the icons, the paddings and the gaps are one piece. A press that begins there may end on the Input. */
    function groundAt(at: Element, isEnd: boolean): Target | undefined {
      const field = place.querySelector("input")
      if (!field || isOff(field) || (at === field && !isEnd)) return undefined
      if (!standsIn(frame, at) || isInButtons(at)) return undefined
      return [frame, field, ownIdOf(field) ?? nameOf(field)]
    }
    const press = heldPress(frame, groundAt, hear)
    look = () => follow(focusedAround(frame))
    look()
    const ends = [
      on(frame, "focusin", (event) => follow(event.target as Element), { capture: true }),
      on(
        frame,
        "focusout",
        ({ relatedTarget: next }) => {
          // What gets it in the frame, or in a panel on a Button there, tells so itself. Here nobody has it yet.
          if (!next || !frame.contains(next as Element)) look()
        },
        { capture: true },
      ),
      () => {
        look = () => {}
        observers.forEach((one) => one.disconnect())
      },
      on(frame, "mousedown", (event) => {
        if (groundAt(event.target as Element, false)) event.preventDefault()
      }),
      on(frame, "click", (event) => {
        const ground = groundAt(event.target as Element, false)
        if (ground && press.allows(event, ground)) input?.focus()
      }),
      press.end,
    ]
    return () => ends.forEach((end) => end())
  }
</script>

{#snippet drawn(icon: IconName | Snippet, name: "startIcon" | "endIcon", look: string)}
  <span data-part={name} class={["icon", look]}>
    {#if typeof icon === "string"}
      <Icon name={icon} width="100%" height="100%" />
    {:else}
      {@render icon()}
    {/if}
  </span>
{/snippet}

<!-- The Input says it, and nobody hears it a second time. -->
{#snippet said(cut: CutText, id: string, name: "startText" | "endText", look: string)}
  <span data-part={name} {id} class={look} aria-hidden="true" {...cut.attributes}>{cut.text}</span>
{/snippet}

{#snippet row(
  frame: HTMLAttributes<HTMLElement>,
  { hasStartButtons, hasEndButtons, start, end }: ReturnType<typeof ends>,
)}
  <div
    data-part="frame"
    {...rest satisfies Rest<InputGroupOptions>}
    {...frame}
    class={["pm-input-group pm-input-group-frame", rest.class]}
    data-start-buttons={hasStartButtons ? "set" : undefined}
    data-end-buttons={hasEndButtons ? "set" : undefined}
    style:--pm-input-group-icon={inRem(iconGrid)}
    style:--pm-input-group-gaps="calc({start.gaps} + {end.gaps})"
    style:--pm-input-group-first="calc({start.fixed})"
    style:--pm-input-group-last="calc({end.fixed})"
    {@attach leads}
  >
    {#if found?.["startButtons"]}
      <Buttons bind:count={first} isOff={input?.isOff ?? false} children={found["startButtons"]} />
    {/if}
    <div class={["middle", { away: hasStartButtons && start.isBare, off: hasEndButtons && end.isBare }]}>
      {#if !start.isBare}
        <span data-part="startEntries" class="pm-input-group-start-entries entries first">
          {#if startIcon !== undefined}{@render drawn(
              startIcon,
              "startIcon",
              "pm-input-group-start-icon",
            )}{/if}
          {#if before}{@render said(cutBefore, `${uid}-start`, "startText", "pm-input-group-start-text")}{/if}
        </span>
      {/if}
      <div bind:this={place} class="input">
        <GroupedInput bind:input {description}>
          <Contents owner="InputGroup" bind:found children={inside} />
        </GroupedInput>
      </div>
      {#if !end.isBare}
        <span data-part="endEntries" class="pm-input-group-end-entries entries">
          {#if behind}{@render said(cutBehind, `${uid}-end`, "endText", "pm-input-group-end-text")}{/if}
          {#if endIcon !== undefined}{@render drawn(endIcon, "endIcon", "pm-input-group-end-icon")}{/if}
        </span>
      {/if}
    </div>
    {#if found?.["endButtons"]}
      <Buttons bind:count={last} isOff={input?.isOff ?? false} children={found["endButtons"]} />
    {/if}
  </div>
{/snippet}

<TextFrame
  look="pm-input-group-frame"
  motion={{ x, line, ring }}
  ownWidth={inputGroupNumbers.ownWidth}
  padding={[ends().start.padding, ends().end.padding].join(" + ")}
  isFocused={input?.isFocused}
  isInvalid={input?.isInvalid}
  source={input}
  isOff={input?.isOff}
  style={rest.style}
>
  {#snippet children(frame)}{@render row(frame, ends())}{/snippet}
</TextFrame>

<style>
  @layer pickman {
    /* The Buttons of both ends stand in this row, and between them all the rest, which is 4 away from them or, where
       the Input itself stands there, 8. What has no room at all ends at the frame. */
    .pm-input-group {
      display: flex;
      align-items: center;
      gap: var(--pm-space-s4);
      overflow: clip;
      cursor: text;
      --pm-input-group-fixed: calc(var(--pm-input-group-first) + var(--pm-input-group-last));
    }

    /* Where the Buttons have no room, the one with the focus moves into sight, and its line too, or the Input. As soon
       as the focus has gone, and no press holds the row any more, nothing scrolls here, and the row is back. */
    .pm-input-group:has(:global([data-buttons] :focus)),
    .pm-input-group:is([data-shows-input], [data-stays]) {
      overflow: hidden;
      scroll-padding: var(--pm-space-s4);
    }

    .pm-input-group[data-state-disabled] {
      cursor: default;
    }

    /* It begins with a third of the room for texts, and has all that the Buttons leave. */
    .middle {
      display: flex;
      flex: 1 1
        calc(
          var(--pm-input-group-fixed) + (100% - var(--pm-input-group-fixed) - var(--pm-input-group-gaps)) / 3
        );
      align-items: center;
      align-self: stretch;
      gap: var(--pm-space-s8);
      min-width: var(--pm-input-group-fixed);
    }

    .away {
      margin-inline-start: calc(var(--pm-space-s8) - var(--pm-space-s4));
    }

    .off {
      margin-inline-end: calc(var(--pm-space-s8) - var(--pm-space-s4));
    }

    .entries {
      display: flex;
      flex: 0 1 auto;
      align-items: center;
      min-width: 0;
      /* Half of the room of the middle, which the Input keeps. */
      --pm-input-group-half: max(0px, (100% - var(--pm-input-group-fixed)) / 2);
    }

    /* The text at the start takes its part first. */
    .first {
      flex-shrink: 0;
      max-width: calc(var(--pm-input-group-half) + var(--pm-input-group-first) - var(--pm-space-s8));
    }

    .input {
      display: grid;
      flex: 1 1 0px;
      grid-template-columns: minmax(0, 1fr);
      align-self: stretch;
      /* The caret needs a place also where the Buttons leave none. */
      min-width: max(1px, (100% - var(--pm-input-group-fixed)) / 2);
      /* The ground that a browser gives to what it has filled in would be a rectangle in the pill. */
      & :global(input:autofill) {
        background-clip: text;
      }
    }

    .icon {
      display: grid;
      grid-template: 100% / 100%;
      flex: none;
    }

    .icon > :global(:is(svg, img)) {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
  }
</style>
