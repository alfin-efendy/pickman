import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

/** The form that has a control, which the attribute `form` may name. What is no control of HTML has it too. */
function formOf(element: HTMLElement): Element | null {
  if ("form" in element) return element.form as HTMLFormElement | null
  const id = element.getAttribute("form")
  const root = element.getRootNode() as Document | ShadowRoot
  return id === null ? element.closest("form") : root.getElementById(id)
}

/**
 * Calls `end` once nobody can say a word about an event any more. That is right behind the last listener on its
 * way, wherever the application stops it. Gives what calls that off. For the first listener of an event.
 */
function atItsEnd(event: Event, end: (late: boolean) => void): () => void {
  const waits = new AbortController()
  const finish = (late: boolean) => {
    callOff()
    end(late)
  }
  // A stop in capture or stopImmediatePropagation() can leave out the listeners below.
  const after = setTimeout(() => finish(true))
  const callOff = () => {
    waits.abort()
    clearTimeout(after)
  }
  const way = event.composedPath()
  // One step at a time: a form can still put a listener on the window while the event is on its way.
  function listen(at: number) {
    way[at]!.addEventListener(
      event.type,
      (now) => {
        if (now !== event) return
        if (event.cancelBubble || at === way.length - 1) finish(false)
        else listen(at + 1)
      },
      { signal: waits.signal },
    )
  }
  listen(0)
  return callOff
}

/**
 * Calls `back` when the form of a control is reset, unless the application refuses that. For what gives a control
 * the value that it started with.
 */
export const onReset =
  (back: (late: boolean) => void): Attachment<HTMLElement> =>
  (element) => {
    // A second reset can come before a stopped one has been heard, and be refused itself.
    const pending = new Set<() => void>()
    // A reset does not leave the shadow root of its form.
    const root = element.getRootNode()
    const first = "host" in root ? root : (element.ownerDocument.defaultView ?? root)
    const end = on(
      first,
      "reset",
      (event) => {
        // In a shadow root the target goes away as soon as the event is over.
        const form = event.target
        const callOff = atItsEnd(event, (late) => {
          pending.delete(callOff)
          // Like the browser, ask which form owns the control after the application's reset handler.
          if (!event.defaultPrevented && form === formOf(element)) back(late)
        })
        pending.add(callOff)
      },
      { capture: true },
    )
    return () => {
      end()
      for (const callOff of pending) callOff()
    }
  }
