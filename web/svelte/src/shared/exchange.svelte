<script lang="ts" module>
  // Shows one content and lets it give way to the next: the old one leaves upward, the new one enters
  // from below, and the width follows. On the web both blur while they pass.
  //
  //   <Exchange key={label} {leave} {enter} {width} {blur}>
  //     {#snippet children(displayed)}
  //       <span>{displayed}</span>
  //     {/snippet}
  //   </Exchange>
  //
  // `displayed` is the value that is on screen now. Toast reuses this for a title that changes.

  import type { Transition } from "../behavior/spring"

  export type ExchangeMotion = {
    leave: { from: number; to: number; transition: Transition }
    enter: { from: number; transition: Transition }
    width: { transition: Transition }
    blur?: { from: number; to: number; transition: Transition } | undefined
  }
</script>

<script lang="ts" generics="T">
  import { onDestroy, untrack, type Snippet } from "svelte"

  import { transitionAt } from "../behavior/spring"
  import { browserClock, type Clock } from "../theme/clock"
  import { getTheme } from "../theme/get-theme"

  type Props = {
    /** When this changes, the content is exchanged. Same value: nothing moves. */
    key: T
    leave: ExchangeMotion["leave"]
    enter: ExchangeMotion["enter"]
    width: ExchangeMotion["width"]
    blur?: ExchangeMotion["blur"]
    /** Gives the value that is on screen now. */
    children: Snippet<[T]>
  }

  let { key, leave, enter, width: widthMotion, blur, children }: Props = $props()

  const theme = getTheme()
  const clock: Clock = browserClock

  let currentEl: HTMLElement | undefined

  // The old value while it leaves, or undefined when idle.
  let old: T | undefined = $state(undefined)
  let previousKey: T = key

  // Animation values.
  let oldY = $state(0)
  let newY = $state(0)
  let oldBlur = $state(0)
  let newBlur = $state(0)
  let outerWidth: number | undefined = $state(undefined)
  let alive = false

  type Anim = {
    start: { position: number; target: number; speed: number }
    transition: Transition
    since: number
  }
  let oldYAnim: Anim | undefined
  let newYAnim: Anim | undefined
  let oldBlurAnim: Anim | undefined
  let newBlurAnim: Anim | undefined
  let widthAnim: Anim | undefined
  let frameId: number | undefined
  let widthFrameId: number | undefined

  function cancelFrame() {
    if (frameId !== undefined) clock.cancel(frameId)
    if (widthFrameId !== undefined) clock.cancel(widthFrameId)
    frameId = undefined
    widthFrameId = undefined
  }

  function requestFrame() {
    if (frameId === undefined) frameId = clock.ask(onFrame)
  }

  function step(anim: Anim | undefined, time: number): [number, Anim | undefined] {
    if (!anim) return [0, undefined]
    const state = transitionAt(anim.transition, anim.start, time - anim.since)
    return [state.position, state.settled ? undefined : anim]
  }

  function onFrame(time: number) {
    frameId = undefined

    ;[oldY, oldYAnim] = step(oldYAnim, time)
    ;[newY, newYAnim] = step(newYAnim, time)
    ;[oldBlur, oldBlurAnim] = step(oldBlurAnim, time)
    ;[newBlur, newBlurAnim] = step(newBlurAnim, time)

    if (widthAnim) {
      const state = transitionAt(widthAnim.transition, widthAnim.start, time - widthAnim.since)
      outerWidth = state.position
      if (state.settled) {
        widthAnim = undefined
        outerWidth = undefined
      }
    }

    // Once the old slot's leave animation is done, remove it.
    if (!oldYAnim && old !== undefined) old = undefined

    alive = !!(oldYAnim || newYAnim || oldBlurAnim || newBlurAnim || widthAnim)
    if (alive) requestFrame()
  }

  $effect(() => {
    const currentKey = key
    untrack(() => {
      if (currentKey === previousKey) return
      if (theme.reduced) {
        // Position jumps under reduced motion.
        previousKey = currentKey
        old = undefined
        newY = 0
        oldY = 0
        newBlur = 0
        oldBlur = 0
        outerWidth = undefined
        alive = false
        cancelFrame()
        oldYAnim = newYAnim = oldBlurAnim = newBlurAnim = widthAnim = undefined
        return
      }
      const now = clock.now()
      const measuredWidth = outerWidth ?? currentEl?.offsetWidth ?? 0

      if (old !== undefined) {
        // Another change while exchanging: the newest key wins, restart the enter.
        oldYAnim = oldBlurAnim = undefined
        old = undefined
        oldY = 0
        oldBlur = 0
      }

      old = previousKey as T
      previousKey = currentKey

      // Old leaves upward.
      oldY = leave.from
      oldYAnim = {
        start: { position: leave.from, target: leave.to, speed: 0 },
        transition: leave.transition,
        since: now,
      }
      // New enters from below.
      newY = enter.from
      newYAnim = {
        start: { position: enter.from, target: 0, speed: 0 },
        transition: enter.transition,
        since: now,
      }
      // Both blur while they pass.
      if (blur) {
        oldBlur = blur.from
        oldBlurAnim = {
          start: { position: blur.from, target: blur.to, speed: 0 },
          transition: blur.transition,
          since: now,
        }
        newBlur = blur.to
        newBlurAnim = {
          start: { position: blur.to, target: blur.from, speed: 0 },
          transition: blur.transition,
          since: now,
        }
      }
      alive = true
      requestFrame()

      // After the content updates, start the width animation.
      // The next frame sees the new content's width.
      if (widthFrameId !== undefined) clock.cancel(widthFrameId)
      widthFrameId = clock.ask(() => {
        widthFrameId = undefined
        const newWidth = currentEl?.offsetWidth ?? 0
        if (Math.abs(measuredWidth - newWidth) > 0.5) {
          const existing = widthAnim
            ? transitionAt(widthAnim.transition, widthAnim.start, now - widthAnim.since)
            : undefined
          widthAnim = {
            start: {
              position: existing?.position ?? measuredWidth,
              target: newWidth,
              speed: existing?.speed ?? 0,
            },
            transition: widthMotion.transition,
            since: now,
          }
          outerWidth = existing?.position ?? measuredWidth
          alive = true
          requestFrame()
        }
      })
    })
  })

  onDestroy(() => cancelFrame())
</script>

<span class="pm-exchange" style:width={outerWidth !== undefined ? `${outerWidth}px` : undefined}>
  {#if old !== undefined}
    <span
      class="pm-exchange-slot pm-exchange-old"
      aria-hidden="true"
      style:transform={`translateY(${oldY}px)`}
      style:filter={oldBlur > 0 ? `blur(${oldBlur}px)` : undefined}
    >
      {@render children(old)}
    </span>
  {/if}
  <span
    bind:this={currentEl}
    class="pm-exchange-slot"
    style:transform={newY !== 0 ? `translateY(${newY}px)` : undefined}
    style:filter={newBlur > 0 ? `blur(${newBlur}px)` : undefined}
  >
    {@render children(key)}
  </span>
</span>

<style>
  .pm-exchange {
    display: inline-flex;
    position: relative;
    overflow: hidden;
    vertical-align: middle;
  }
  .pm-exchange-slot {
    display: inline-flex;
    white-space: nowrap;
  }
  .pm-exchange-old {
    position: absolute;
    left: 0;
    right: 0;
  }
</style>
