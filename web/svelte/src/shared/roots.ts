// An element may stand in a shadow root, and that in another one. Outside of a root, an event names what holds the
// root and not what stands in it, and `contains` ends at the edge of the root.

/** The document or the shadow root in which an element stands, and then each one around that. */
export function rootsOf(element: Node): Node[] {
  const root = element.getRootNode()
  return isShadow(root) ? [root, ...rootsOf(root.host)] : [root]
}

export const isShadow = (root: Node): root is ShadowRoot => "host" in root

/**
 * Whether an element stands in an area of the page, or is that. A panel on a Button in there is none of it: one sees
 * it above the page.
 */
export function standsIn(area: Element, element: Element): boolean {
  const panel = element.closest("[popover]")
  return area.contains(element) && !(panel && area.contains(panel))
}

/** Whether an element stands in another one, or is that, also in a shadow root in there. */
export function holds(outer: Node, inner: Node | null | undefined): boolean {
  if (!inner) return false
  if (outer.contains(inner)) return true
  const root = inner.getRootNode()
  return isShadow(root) && holds(outer, root.host)
}
