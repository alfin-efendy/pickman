// A press on a scroll bar of the browser names the element that scrolls, as one on its content does. Where the bar
// takes room, its place tells the two apart. One that lies over the content, as on a phone, takes none.

/** Whether an event of the pointer lies on a scroll bar of the page, or of an area in it. */
export function isOnScrollBar(event: MouseEvent): boolean {
  const area = event.composedPath()[0] as HTMLElement
  const { clientX: x, clientY: y } = event
  // Nothing but an element of HTML scrolls, and the window or the document may be named by a script.
  if (!("offsetWidth" in area)) return false
  const { documentElement, defaultView } = area.ownerDocument
  if (area === documentElement) {
    // Where it stands at the left, WebKit counts from its other side.
    const { clientWidth, clientHeight, scrollWidth } = documentElement
    const isBarBelow = scrollWidth > clientWidth && y >= clientHeight
    return x < 0 || x >= clientWidth || isBarBelow
  }
  const { offsetWidth, offsetHeight, clientWidth, clientHeight } = area
  // What stands in a line of text has no box of its own.
  if (clientWidth === 0) return false
  const style = defaultView!.getComputedStyle(area)
  const line = (side: "Left" | "Right" | "Top" | "Bottom") => parseFloat(style[`border${side}Width`])
  const bars = {
    beside: offsetWidth - line("Left") - line("Right") - clientWidth,
    below: offsetHeight - line("Top") - line("Bottom") - clientHeight,
  }
  const { left, top, width, height } = area.getBoundingClientRect()
  // From its padding on, in its own lengths: it may be drawn larger than it is.
  const across = ((x - left) * offsetWidth) / width - line("Left")
  const down = ((y - top) * offsetHeight) / height - line("Top")
  const has = (overflow: string, bar: number) => (overflow === "auto" || overflow === "scroll") && bar >= 1
  const isInside =
    across >= 0 && across < clientWidth + bars.beside && down >= 0 && down < clientHeight + bars.below
  // An area that is read from right to left has its bar at the left.
  const isBeside = style.direction === "rtl" ? across < bars.beside : across >= clientWidth
  return (
    isInside &&
    ((has(style.overflowY, bars.beside) && isBeside) ||
      (has(style.overflowX, bars.below) && down >= clientHeight))
  )
}
