// What stands in the page of a case, by the names that the case uses: parts, where they are, and the
// focus. `data-part` names a part, and `data-use` another component that the fixture brings along.

/** A part by the name that a case gives it, such as `row/large` or `field.control`. */
type Name = { use: string | undefined; part: string }

export type Box = { left: number; top: number; right: number; bottom: number }

/** The parts that the contract under test names. The page sets them. */
let named: ReadonlySet<string> = new Set()
export const nameParts = (names: string[]): void => void (named = new Set(names))

function nameIn(name: string): Name {
  // Only before the entry: a value may hold a dot, as in `row/gpt-5.1`.
  const [, use, part] = /^(?:([^./]+)\.)?(.+)$/.exec(name)!
  return { use, part: part! }
}

const useAround = (element: Element) => element.closest<HTMLElement>("[data-use]")?.dataset["use"]
const partOf = (element: Element) => (element as HTMLElement).dataset["part"]
export const isDrawn = (element: Element) => element.getClientRects().length > 0

/**
 * The part of this name. A component that this one brought along may use the same name, further in or
 * further on, so the first one counts, and before all others one that has a place on the page.
 */
export function partCalled(name: string): Element | undefined {
  const { use, part } = nameIn(name)
  const all = [...document.querySelectorAll("[data-part]")].filter(
    (element) => partOf(element) === part && useAround(element) === use,
  )
  return all.find(isDrawn) ?? all[0]
}

export function boxOf(element: Element): Box {
  const { left, top, right, bottom } = element.getBoundingClientRect()
  return { left, top, right, bottom }
}

export const meet = (one: Box, other: Box): Box => ({
  left: Math.max(one.left, other.left),
  top: Math.max(one.top, other.top),
  right: Math.min(one.right, other.right),
  bottom: Math.min(one.bottom, other.bottom),
})

export const hasArea = ({ left, top, right, bottom }: Box) => right > left && bottom > top

/** Neither it nor what stands around it has an opacity of 0 or is hidden. */
export const isShown = (element: Element) =>
  element.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })

/** How a text for screen readers alone is taken off the screen. */
export const isClippedAway = ({ clipPath, clip }: CSSStyleDeclaration) =>
  /^inset\((50|100)%/.test(clipPath) || /^rect\(0px,? 0px,? 0px,? 0px\)$/.test(clip)

export const isClear = (color: string) => /^transparent$|^rgba\(.*, 0\)$|\/ 0\)$/.test(color)

/** Whether it draws something of its own: a fill, a line, a shadow, a text or a picture. */
function drawsItself(element: Element): boolean {
  if (element.matches("img, canvas, video, input, textarea, select, svg *")) return true
  const style = getComputedStyle(element)
  return (
    !isClear(style.backgroundColor) ||
    style.backgroundImage !== "none" ||
    style.boxShadow !== "none" ||
    parseFloat(style.borderTopWidth) > 0 ||
    [...element.childNodes].some((child) => child instanceof Text && child.data.trim() !== "")
  )
}

/**
 * Whether all that it would show is hidden, such as the check of a box that is not checked. What shows
 * nothing anyway, such as a press area, counts as seen.
 */
function isFadedOut(element: Element): boolean {
  const inside = [...element.querySelectorAll("*")].filter((child) => !child.matches("defs, defs *, title"))
  if (!inside.some((child) => isDrawn(child) && !isShown(child))) return false
  return ![element, ...inside].some((one) => isDrawn(one) && isShown(one) && drawsItself(one))
}

/** The piece of an element that can be seen, or nothing: it is hidden, cut off or outside the window. */
export function seenOf(element: Element): Box | undefined {
  if (!isDrawn(element) || !isShown(element) || isFadedOut(element)) return undefined
  let box = meet(boxOf(element), { left: 0, top: 0, right: innerWidth, bottom: innerHeight })
  let isFixed = false
  let isAbsolute = false
  for (let at: Element | null = element; at; at = at.parentElement) {
    const style = getComputedStyle(at)
    if (isClippedAway(style)) return undefined
    // What is placed in an element further out is not cut off by the ones in between.
    const isPlaced = style.position !== "static" || style.transform !== "none"
    const isPage = at === document.body || at === document.documentElement
    const cuts = at !== element && !isFixed && !isPage && (isPlaced || !isAbsolute)
    if (cuts && style.overflowX !== "visible") {
      const { left, right } = boxOf(at)
      box = meet(box, { ...box, left, right })
    }
    if (cuts && style.overflowY !== "visible") {
      const { top, bottom } = boxOf(at)
      box = meet(box, { ...box, top, bottom })
    }
    // What lies in the top layer or is fixed to the window leaves the boxes around it.
    isFixed ||= style.position === "fixed" || at.matches(":popover-open, dialog:modal")
    if (isPlaced) isAbsolute = style.position === "absolute"
  }
  return hasArea(box) ? box : undefined
}

/** Whether the text at an element goes from right to left. */
export const isRightToLeft = (element: Element): boolean => getComputedStyle(element).direction === "rtl"

/** Whether this is the part that a case means by its name, and not one that a part brought along. */
function nameOf(element: Element): string | undefined {
  const part = partOf(element)
  if (part === undefined) return undefined
  const use = useAround(element)
  if (use === undefined && !named.has(part.split("/")[0]!)) return undefined
  const name = use === undefined ? part : `${use}.${part}`
  return partCalled(name) === element ? name : undefined
}

/** The part that an element belongs to: the nearest around it, and none beyond another component. */
function partAround(element: Element): string | undefined {
  for (let at: Element | null = element; at; at = at.parentElement) {
    const name = nameOf(at)
    if (name !== undefined) return name
    if (at.hasAttribute("data-use")) return undefined
  }
  return undefined
}

type Point = { x: number; y: number }

/** Where a step strikes a part, or the other part that lies over all of it. */
export type Strike = Point | { under: string }

/** Outwards from the middle, as shares of the way to an edge: the sides first, then the corners. */
const WAYS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const

/** The middle of a box, then points further and further out, up to one px from its edge. */
function pointsIn({ left, top, right, bottom }: Box): Point[] {
  const middle = { x: (left + right) / 2, y: (top + bottom) / 2 }
  const across = Math.max(0, (right - left) / 2 - 1)
  const down = Math.max(0, (bottom - top) / 2 - 1)
  const further = [1 / 4, 1 / 2, 3 / 4, 1].flatMap((share) =>
    WAYS.map(([x, y]) => ({ x: middle.x + x * share * across, y: middle.y + y * share * down })),
  )
  return [middle, ...further]
}

/** The browser counts the backdrop of a modal dialog as the dialog, but nothing of it is drawn there. */
function isBackdrop(element: Element, { x, y }: Point): boolean {
  const { left, top, right, bottom } = boxOf(element)
  return element.matches("dialog:modal") && (x < left || x >= right || y < top || y >= bottom)
}

/** The first other part among these, unless it stands around this one. */
const otherPartIn = (elements: Element[], part: Element) =>
  elements.map(partAround).find((name) => name !== undefined && !partCalled(name)!.contains(part))

/**
 * The point at which a step strikes a part that can be seen: one of the part itself, else one of what
 * stands inside it, else one that no other part lies over. Of each, the one nearest to the middle. A
 * part that takes no pointer, such as a disabled control, is struck too, and does not answer. When other
 * parts stand inside such a one, as a card in its scrim, a point beside them comes first.
 */
export function strikeOf(name: string): Strike | undefined {
  const part = partCalled(name)
  const seen = part && seenOf(part)
  if (!part || !seen) return undefined
  const all = pointsIn(seen).map((point) => {
    const there = document.elementsFromPoint(point.x, point.y).filter((one) => !isBackdrop(one, point))
    /** How many lie over it, or -1 when it does not lie there or takes no pointer. */
    const over = there.findIndex((element) => part.contains(element))
    return {
      point,
      over,
      takesPointer: there.includes(part),
      isOwn: over === 0 && partAround(there[0]!) === name,
      under: otherPartIn(over < 0 ? there : there.slice(0, over), part),
    }
  })
  const reached = all.filter(({ over }) => over >= 0)
  const points = reached.length > 0 ? reached : all
  // Where a part that takes the pointer is not hit, nothing of it lies there: its corners are round.
  const isShutOff = !all.some(({ takesPointer }) => takesPointer)
  const best =
    points.find(({ isOwn }) => isOwn) ??
    all.find(({ over, under }) => isShutOff && over < 0 && under === undefined) ??
    points.find(({ over }) => over === 0) ??
    points.find(({ under }) => under === undefined)
  if (best) return best.point
  const { point, under } = points[0]!
  return reached.length > 0 ? { under: under! } : point
}

const partsIn = (element: Element) =>
  [...element.querySelectorAll("[data-part]")].filter((part) => nameOf(part) !== undefined).length

/**
 * The part that has the focus when this element has it. What stands between two parts has that of the
 * outer one only when it stands around every part in there. Else it belongs to neither of them.
 */
function partFocusedBy(element: Element): string | undefined {
  const name = partAround(element)
  const inside = partsIn(element)
  if (name === undefined || name === nameOf(element) || inside === 0) return name
  return inside === partsIn(partCalled(name)!) ? name : undefined
}

/** What has the keyboard focus: the name of its part, or null when nothing on the page has it. */
export function focusedPart(): string | null {
  const element = document.activeElement
  if (!element || element === document.body || element === document.documentElement) return null
  const around = partAround(element) ?? useAround(element)
  return (
    partFocusedBy(element) ??
    (around === undefined ? "something that is no part" : `something inside ${around}`)
  )
}

const FOCUSABLE = "a[href], button, input, select, textarea, summary, iframe, [tabindex], [contenteditable]"

/** What takes the focus when this part has it. One that Tab leaves out can have it too, but comes last. */
export function focusableOf(name: string): HTMLElement | undefined {
  const part = partCalled(name)
  if (!part) return undefined
  const all = [part, ...part.querySelectorAll(FOCUSABLE)].filter(
    (element): element is HTMLElement =>
      element.matches(FOCUSABLE) &&
      !element.matches(":disabled") &&
      isDrawn(element) &&
      partFocusedBy(element) === name,
  )
  return all.find((element) => element.tabIndex >= 0) ?? all[0]
}

/** The selected text in what has the focus, or null when no text stands there. */
export function selectedText(): string | null {
  const element = document.activeElement
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    const { value, selectionStart, selectionEnd } = element
    return selectionStart === null || selectionEnd === null ? null : value.slice(selectionStart, selectionEnd)
  }
  if (element instanceof HTMLElement && element.isContentEditable) return getSelection()?.toString() ?? ""
  return null
}
