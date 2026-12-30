// How a Textarea grows in a browser that does not know `field-sizing`: the rows of its text are counted, and the
// attribute `rows` gives it the height.

import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

import { asIf } from "../shared/as-if"

/** What a server knows of the rows of a text. How its lines wrap, only a browser can tell. */
export const linesOf = (text: string): number => text.split(/\r\n?|\n/).length

/** Whether the browser gives the field the height of its text. */
export const growsByItself = (element: HTMLTextAreaElement): boolean =>
  getComputedStyle(element).getPropertyValue("field-sizing") === "content"

/** How many rows the text of a field takes as it stands on the page, or its placeholder while there is none. */
export function countRows(element: HTMLTextAreaElement): number {
  const { marginBottom, lineHeight } = getComputedStyle(element)
  // Only a field that is too low tells how high its text is. The room below it keeps the page as high as it
  // was, or that would scroll. A scroll bar would take width from the text.
  const squeezed = {
    "min-height": "0",
    height: "0",
    // WebKit leaves it out for a placeholder, and nobody else does.
    "padding-block": "0",
    "margin-bottom": `${parseFloat(marginBottom) + element.offsetHeight}px`,
    overflow: "hidden",
  }
  const text = asIf(element, squeezed, () => element.scrollHeight)
  return Math.round(text / parseFloat(lineHeight))
}

/**
 * Calls `count` when the lines may wrap elsewhere: the field is wider or narrower, its text is larger, or it has
 * another font, of the theme or one that comes late.
 */
export const onNewLines =
  (
    isCounted: (element: HTMLTextAreaElement) => boolean,
    count: (element: HTMLTextAreaElement) => void,
  ): Attachment<HTMLTextAreaElement> =>
  (element) => {
    let asked: number | undefined
    const page = element.ownerDocument
    let isThere = true
    // In the next frame, because a size that changes while sizes are told is an error of the page.
    const ask = () => {
      if (!isThere || !isCounted(element)) return
      asked ??= requestAnimationFrame(() => {
        asked = undefined
        count(element)
        waitForFont()
      })
    }
    /** WebKit tells of a font that comes late with this promise alone, and not with the event below. */
    const waitForFont = () => {
      if (page.fonts.status === "loading") void page.fonts.ready.then(ask)
    }
    waitForFont()
    const sizes = new ResizeObserver(ask)
    sizes.observe(element)
    // No field is told of its font. The theme writes that into the head of the page, as every stylesheet stands there.
    const styles = new MutationObserver(ask)
    styles.observe(page.head, { childList: true, subtree: true, characterData: true })
    const fonts = on(page.fonts, "loadingdone", ask)
    return () => {
      isThere = false
      sizes.disconnect()
      styles.disconnect()
      fonts()
      if (asked !== undefined) cancelAnimationFrame(asked)
    }
  }
