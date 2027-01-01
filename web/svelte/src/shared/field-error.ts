// Has a screen reader say the error of a Field once: with the control when the focus goes there in the same
// moment, and else by itself.
//
//   const errors = errorSaid(() => theControl(), () => isHeard)
//   <div {@attach errors.watches}>      around the control
//   errors.appear("Enter a name.")      when an error comes, or another text of it
//   errors.go()                         when it goes
//   errors.hear()                       when it is heard again, as in a panel that turns round on its way out

import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

import { announce, standBy } from "./announce"

export type ErrorSaid = {
  readonly watches: Attachment<HTMLElement>
  appear(text: string): void
  go(): void
  hear(): void
}

/**
 * How many frames an error waits for the focus. An application may move the focus only in a callback of the next
 * frame, which can run behind the one of this module.
 */
const FRAMES = 2

/**
 * `control` gives the control as it is now, which may be another one by then. While `isHeard` says no, an error is not
 * said but waits for `hear`: the panel around it is on its way out.
 */
export function errorSaid(control: () => Element | null, isHeard: () => boolean): ErrorSaid {
  /** The error that nobody has heard yet. */
  let waiting: string | undefined
  let asked: number | undefined
  /** The control that has got the focus in this frame. */
  let arrived: Element | undefined

  function forget() {
    if (asked !== undefined) cancelAnimationFrame(asked)
    waiting = asked = undefined
  }

  function wait(frames: number) {
    asked = requestAnimationFrame(() => {
      if (frames > 1) return wait(frames - 1)
      asked = undefined
      if (!isHeard()) return
      const text = waiting!
      forget()
      announce(text, "status")
    })
  }

  return {
    watches(area) {
      standBy("status")
      let frame: number | undefined
      const arrive = ({ target, relatedTarget }: FocusEvent) => {
        const it = control()
        // From one entry of a group to the next, a screen reader does not read the group again.
        if (!it?.contains(target as Node) || it.contains(relatedTarget as Node | null)) return
        // It reads the error with the control, also when the focus only passes.
        forget()
        arrived = it
        if (frame !== undefined) cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => (frame = arrived = undefined))
      }
      // On its way down to the control, where the application may keep it to itself.
      const end = on(area, "focusin", arrive, { capture: true })
      return () => {
        end()
        forget()
        if (frame !== undefined) cancelAnimationFrame(frame)
        arrived = undefined
      }
    },

    appear(text) {
      forget()
      const isThere =
        arrived !== undefined &&
        arrived === control() &&
        arrived.contains((arrived.getRootNode() as Document | ShadowRoot).activeElement)
      if (isThere) return
      waiting = text
      wait(FRAMES)
    },

    go: forget,

    hear() {
      if (waiting !== undefined && asked === undefined) wait(FRAMES)
    },
  }
}
