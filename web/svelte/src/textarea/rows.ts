// How a Textarea grows in a browser that does not know `field-sizing`: the rows of its text are counted, and the
// attribute `rows` gives it the height.

import type { Attachment } from "svelte/attachments"

/** What a server knows of the rows of a text. How its lines wrap, only a browser can tell. */
export const linesOf = (text: string): number => text.split(/\r\n?|\n/).length

/** Whether the browser gives the field the height of its text. */
export const growsByItself = (element: HTMLTextAreaElement): boolean =>
  getComputedStyle(element).getPropertyValue("field-sizing") === "content"

/** How many rows the text of a field takes as it stands on the page. */
export function countRows(element: HTMLTextAreaElement): number {
  const { paddingTop, paddingBottom, marginBottom, lineHeight } = getComputedStyle(element)
  // Only a field that is too low tells how high its text is. The room below it keeps the page as high as it
  // was, or that would scroll. A scroll bar would take width from the text.
  const squeezed = {
    "min-height": "0",
    height: "0",
    "margin-bottom": `${parseFloat(marginBottom) + element.offsetHeight}px`,
    overflow: "hidden",
  }
  const { style } = element
  const before = Object.keys(squeezed).map(
    (name) => [name, style.getPropertyValue(name), style.getPropertyPriority(name)] as const,
  )
  for (const [name, value] of Object.entries(squeezed)) style.setProperty(name, value, "important")
  const text = element.scrollHeight - parseFloat(paddingTop) - parseFloat(paddingBottom)
  for (const [name, value, priority] of before) style.setProperty(name, value, priority)
  return Math.round(text / parseFloat(lineHeight))
}

/** Calls `count` when the lines may wrap elsewhere: the field is wider or narrower, or its text is larger. */
export const onNewSize =
  (count: (element: HTMLTextAreaElement) => void): Attachment<HTMLTextAreaElement> =>
  (element) => {
    if (growsByItself(element)) return
    let asked: number | undefined
    // In the next frame, because a size that changes while sizes are told is an error of the page.
    const sizes = new ResizeObserver(() => {
      asked ??= requestAnimationFrame(() => {
        asked = undefined
        count(element)
      })
    })
    sizes.observe(element)
    return () => {
      sizes.disconnect()
      if (asked !== undefined) cancelAnimationFrame(asked)
    }
  }
