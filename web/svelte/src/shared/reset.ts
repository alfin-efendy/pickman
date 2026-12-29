import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

/**
 * Calls `back` when the form around an element is reset, unless the application refuses that. For what gives
 * a control the value that it started with.
 */
export const onReset =
  (back: () => void): Attachment<HTMLElement> =>
  (element) => {
    // A reset does not leave the shadow root of its form.
    const root = element.getRootNode()
    return on("host" in root ? root : element.ownerDocument, "reset", (event) => {
      if (event.target === element.closest("form") && !event.defaultPrevented) back()
    })
  }
