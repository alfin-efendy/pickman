// One line of text that ends with an ellipsis where its room is too small. Screen readers still get the
// whole text, because all of it stands on the page.
//
//   const cut = cutText(() => label)
//   <span data-part="label" class="pm-button-label" {...cut.attributes}>{cut.text}</span>

import "./cut-text.css"

import { getContext, setContext } from "svelte"
import { createAttachmentKey } from "svelte/attachments"
import type { HTMLAttributes } from "svelte/elements"

import { zoomOf } from "./lengths"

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

const KEY = Symbol("pickman tight room")

/**
 * For what gives its Buttons less room than they ask for. Each of them keeps room for the ellipsis of its label. A
 * panel calls it with `false`: what stands in there has room of its own.
 */
export const setTightRoom = (isTight = true): void => void setContext(KEY, isTight)

/** A text of one or two letters is hardly wider than an ellipsis, and stays whole. */
const isShort = (text: string) => [...text].length <= 2

const characters = new Intl.Segmenter()

/** How wide the first units of a text would be without the ellipsis, or all of it. */
function widthOf(holder: HTMLElement, units?: number): number {
  const range = document.createRange()
  range.selectNodeContents(holder)
  const text = [...holder.childNodes].find((node) => node instanceof Text)
  if (units !== undefined && text) range.setEnd(text, Math.min(units, text.length))
  return range.getBoundingClientRect().width
}

/**
 * In the window, as the widths above, also where the application zooms or scales what stands around the text. It is
 * measured in the size in which the zoom has it drawn: where a system draws letters in whole pixels, as Chromium does on
 * Linux, it has another width there. A scale only makes the picture larger.
 */
function widthOfEllipsis(holder: HTMLElement): number {
  const { fontStyle, fontWeight, fontSize, fontFamily, width } = getComputedStyle(holder)
  const zoom = zoomOf(holder)
  const scale = holder.getBoundingClientRect().width / (parseFloat(width) * zoom) || 1
  const ruler = document.createElement("canvas").getContext("2d")!
  ruler.font = `${fontStyle} ${fontWeight} ${parseFloat(fontSize) * zoom}px ${fontFamily}`
  return ruler.measureText("\u2026").width * scale
}

/** Shows the ellipsis alone while the first letter does not fit beside it. A browser would cut off the ellipsis. */
function watchRoom(holder: HTMLElement, text: string): () => void {
  const [first] = characters.segment(text)
  const look = () => {
    const room = holder.getBoundingClientRect().width + ROUNDING
    const least = () => widthOf(holder, first?.segment.length ?? 0) + widthOfEllipsis(holder)
    holder.toggleAttribute("data-dots", widthOf(holder) > room && least() > room)
  }
  look()
  // It hears of a new room before the browser draws it.
  const sizes = new ResizeObserver(look)
  sizes.observe(holder)
  return () => sizes.disconnect()
}

/**
 * Call it while the component starts. `isTight` is for a text whose room may be smaller than one letter and the
 * ellipsis, as in a row where others come first.
 */
export function cutText(text: () => string, isTight = false): CutText {
  let element: HTMLElement | undefined
  const keepsRoom = getContext<boolean | undefined>(KEY) ?? false
  const attributes = {
    "data-cut-text": "",
    [createAttachmentKey()]: (holder: HTMLElement) => {
      element = holder
      const end = isTight || keepsRoom ? watchRoom(holder, text()) : undefined
      return () => {
        element = undefined
        end?.()
      }
    },
  }
  return {
    get text() {
      return text()
    },
    get attributes() {
      return keepsRoom ? { ...attributes, "data-tight": isShort(text()) ? "whole" : "cut" } : attributes
    },
    get isCut() {
      return element !== undefined && widthOf(element) > element.getBoundingClientRect().width + ROUNDING
    },
  }
}
