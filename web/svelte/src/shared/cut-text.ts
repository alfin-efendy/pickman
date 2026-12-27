// One line of text that ends with an ellipsis where its room is too small. Screen readers still get the
// whole text, because all of it stands on the page.
//
//   const cut = cutText(() => label)
//   <span data-part="label" class="pm-button-label" {...cut.attributes}>{cut.text}</span>

import "./cut-text.css"

import { createAttachmentKey } from "svelte/attachments"
import type { HTMLAttributes } from "svelte/elements"

export type CutText = {
  /** The whole text. */
  readonly text: string
  /** For the element that holds the text and nothing else. */
  readonly attributes: HTMLAttributes<HTMLElement>
  /** Whether some of the text is not seen now. It is measured when somebody asks. */
  readonly isCut: boolean
}

/** Less than this is rounding, and no letter. */
const ROUNDING = 0.1

/** Call it while the component starts. */
export function cutText(text: () => string): CutText {
  let element: HTMLElement | undefined
  const attributes = {
    "data-cut-text": "",
    [createAttachmentKey()]: (holder: HTMLElement) => {
      element = holder
      return () => (element = undefined)
    },
  }
  return {
    get text() {
      return text()
    },
    attributes,
    get isCut() {
      if (!element) return false
      // The browser measures the letters as they would stand without the ellipsis.
      const letters = document.createRange()
      letters.selectNodeContents(element)
      return letters.getBoundingClientRect().width > element.getBoundingClientRect().width + ROUNDING
    },
  }
}
