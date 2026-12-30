// What a layer over the page has to know of the lengths around it. An application may zoom the page or a piece of
// it, and its scroll bars may take some of the window.

import { isShadow } from "./roots"

/**
 * By how much the `zoom` on an element and on all around it makes a length of its style longer. What a browser
 * measures in the window counts it already.
 */
export function zoomOf(element: Element): number {
  // Not every browser of January 2026 has it.
  const { currentCSSZoom } = element as { currentCSSZoom?: number }
  if (currentCSSZoom !== undefined) return currentCSSZoom
  const own = Number(getComputedStyle(element).zoom) || 1
  const root = element.getRootNode()
  const around = element.parentElement ?? (isShadow(root) ? root.host : null)
  return around ? own * zoomOf(around) : own
}

/**
 * The size of the window without its scroll bars, in the lengths of a layer that is `fixed` in it. Undefined for a
 * layer that is not shown.
 */
export function windowAround(layer: Element): { width: number; height: number } | undefined {
  const { left, width, right, top, height, bottom } = getComputedStyle(layer)
  const sum = (...lengths: string[]) => lengths.reduce((all, one) => all + parseFloat(one), 0)
  const size = { width: sum(left, width, right), height: sum(top, height, bottom) }
  return Number.isNaN(size.width + size.height) ? undefined : size
}
