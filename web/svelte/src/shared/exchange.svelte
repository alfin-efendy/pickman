<script lang="ts" module>
  // Shows one content and lets it give way to the next: the old one leaves upwards, the new one enters from
  // below, and the width follows. With an `opacity` in both movements, each fades with its own.
  //
  //   let before = 0
  //   $effect.pre(() => {
  //     void label
  //     before = untrack(() => widthOf(badge))
  //   })
  //   <Exchange content={label} {leave} {enter} {width} whole={() => badge} before={() => before}>
  //     {#snippet children(shown)}{shown}{/snippet}
  //   </Exchange>

  import type { Transition } from "../behavior/spring"

  type Movement = { readonly from: number; readonly to: number; readonly transition: Transition }

  /**
   * How one of the two passes: from where to where, and with how much blur. It fades where its contract says so, also
   * under reduced motion, unless that lets it jump.
   */
  export type Passing = {
    readonly y: Movement
    readonly blur: Movement
    readonly opacity?: Movement & { readonly reduced: string }
  }

  export const widthOf = (element: HTMLElement | undefined) => element?.getBoundingClientRect().width ?? 0
</script>

<script lang="ts" generics="T">
  import { untrack, type Snippet } from "svelte"

  import { moving } from "../theme/moving"

  type Props = {
    /** When this changes, it is exchanged. */
    content: T
    leave: Passing
    enter: Passing
    /** How the width follows. */
    width: Transition
    /** What holds the content. All of it goes to its new width, also where more in it changes. */
    whole: () => HTMLElement | undefined
    /** How wide that was before the page has changed, which only its own component can tell. */
    before: () => number
    /** Draws a content. The old one, for which `isOld` is yes, no screen reader hears. */
    children: Snippet<[content: T, isOld: boolean]>
  }

  let { content, leave, enter, width: follows, whole, before, children }: Props = $props()

  let area: HTMLElement

  const y = moving(0, "place")
  const blur = moving(0, "place")
  const oldY = moving(0, "place")
  const oldBlur = moving(0, "place")
  const opacity = moving(1, "look")
  const oldOpacity = moving(1, untrack(() => leave.opacity?.reduced === "jump") ? "place" : "look")
  const width = moving(0, "place")

  /** The one that leaves, or has left. */
  let old = $state.raw<{ content: T }>()
  /** Less than this is rounding, and no other width. */
  const NEAR = 0.5
  /** The width at the end of its way. */
  let goal = $state.raw(0)
  const leaves = $derived(
    oldY.value !== leave.y.to ||
      oldBlur.value !== leave.blur.to ||
      (leave.opacity !== undefined && oldOpacity.value !== leave.opacity.to),
  )

  let shown = untrack(() => content)
  $effect(() => {
    const now = content
    if (now === shown) return
    untrack(() => {
      // The one that has just come goes on from where it is, and the one before it is gone.
      old = { content: shown }
      shown = now
      oldY.jump(y.value)
      oldY.to(leave.y.to, leave.y.transition)
      oldBlur.jump(blur.value)
      oldBlur.to(leave.blur.to, leave.blur.transition)
      y.jump(enter.y.from)
      y.to(enter.y.to, enter.y.transition)
      blur.jump(enter.blur.from)
      blur.to(enter.blur.to, enter.blur.transition)
      if (leave.opacity) {
        oldOpacity.jump(seen(opacity.value))
        oldOpacity.to(leave.opacity.to, leave.opacity.transition)
      }
      if (enter.opacity) {
        opacity.jump(enter.opacity.from)
        opacity.to(enter.opacity.to, enter.opacity.transition)
      }

      const kept = area.style.width
      area.style.width = ""
      goal = widthOf(area)
      const others = widthOf(whole()) - goal
      area.style.width = kept
      // All of it has the width that it had. On its way it takes its speed along, unless something else
      // beside the content has changed too.
      const start = before() - others
      if (kept === "" || Math.abs(start - width.value) > NEAR) width.jump(start)
      width.to(goal, follows)
    })
  })

  /** A spring goes a little further than its end, where there is no blur and nothing to fade. */
  const blurred = (by: number) => (by > 0 ? `blur(${by}px)` : undefined)
  const seen = (opacity: number) => Math.min(1, Math.max(0, opacity))
  const faded = (opacity: number) => (opacity >= 1 ? undefined : seen(opacity))
  const moved = (by: number) => (by === 0 ? undefined : `translateY(${by}px)`)
</script>

<span
  bind:this={area}
  class="area"
  style:width={old && width.value !== goal ? `${Math.max(0, width.value)}px` : undefined}
>
  <span
    class="content"
    style:transform={moved(y.value)}
    style:filter={blurred(blur.value)}
    style:opacity={faded(opacity.value)}
  >
    {@render children(content, false)}
  </span>
  {#if old && leaves}
    <span
      class="content old"
      aria-hidden="true"
      style:transform={moved(oldY.value)}
      style:filter={blurred(oldBlur.value)}
      style:opacity={faded(oldOpacity.value)}
    >
      {@render children(old.content, true)}
    </span>
  {/if}
</span>

<style>
  @layer pickman {
    .area {
      display: grid;
      position: relative;
      grid-template-columns: minmax(0, max-content);
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
    }

    .content {
      display: grid;
      grid-template-columns: minmax(0, max-content);
    }

    .old {
      position: absolute;
      inset: 0 auto auto 0;
    }
  }
</style>
