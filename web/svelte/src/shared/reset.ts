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
function atItsEnd(event: Event, end: () => void): () => void {
  const waits = new AbortController()
  const finish = () => {
    callOff()
    end()
  }
  // Only stopImmediatePropagation() leaves out the listeners below.
  const after = setTimeout(finish)
  const callOff = () => {
    waits.abort()
    clearTimeout(after)
  }
  const way = event.composedPath()
  for (const place of way)
    place.addEventListener(
      event.type,
      // `cancelBubble` tells whether somebody has stopped it.
      (now) => void (now === event && (event.cancelBubble || place === way.at(-1)) && finish()),
      { signal: waits.signal },
    )
  return callOff
}

/**
 * Calls `back` when the form of a control is reset, unless the application refuses that. For what gives a control
 * the value that it started with.
 */
export const onReset =
  (back: () => void): Attachment<HTMLElement> =>
  (element) => {
    let callOff = () => {}
    // A reset does not leave the shadow root of its form.
    const root = element.getRootNode()
    const first = "host" in root ? root : (element.ownerDocument.defaultView ?? root)
    const end = on(
      first,
      "reset",
      (event) => {
        if (event.target !== formOf(element)) return
        callOff()
        callOff = atItsEnd(event, () => {
          if (!event.defaultPrevented) back()
        })
      },
      { capture: true },
    )
    return () => {
      end()
      callOff()
    }
  }
