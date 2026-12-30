// Runs in a page and reads the texts that somebody sees there: which of them are cut or have no room, as
// they may be when the user wants a larger text, and in which colours they stand.

import { COMPONENTS } from "../../../../tools/contracts/names"
import { iconPaths } from "../../../svelte/src/tokens/icons"
import { boxOf, hasArea, isClear, isClippedAway, isDrawn, isShown, meet, type Box } from "../runner/parts"

/**
 * The components whose texts stand in one line and may end with an ellipsis, by the names of their files:
 * section 1 of docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md names them, and the Input Group,
 * whose two texts leave the Input its room. Where only some parts are meant, they stand behind the name: the open
 * list of a Select wraps its rows.
 */
export const ONE_LINE: { [component: string]: readonly string[] | undefined } = {
  button: undefined,
  toggle: undefined,
  "toggle-group": undefined,
  tabs: ["tab"],
  badge: undefined,
  "input-group": ["start-text", "end-text"],
  "dropdown-menu": ["row"],
  select: ["trigger"],
}

/** The component that may end with an ellipsis when it has the option `maxLines`, and the attribute of that. */
export const SEVERAL_LINES = "typography"
const MAX_LINES = "[data-max-lines]"

/** Less than this is rounding, and nobody sees it. */
const LEAST = 0.5

type Text = {
  words: string
  /** The letters themselves, or a field. */
  node: Node
  /** What the text stands in: an element, or a field that shows it. */
  element: Element
  /** The lines that its letters stand in. Of a field, the box inside its own line. */
  lines: Box[]
  /** What is wrong inside a field, where no line can be measured. */
  fault?: string
}

/** What a class such as `pm-toggle-group-item` says: the component, and the part behind it. */
function partOf(name: string): { component: string; part: string } | undefined {
  // `pm-toggle-group` begins with `pm-toggle` too, so the longest name counts.
  const files = COMPONENTS.map(({ file }) => file).sort((one, other) => other.length - one.length)
  const component = files.find((file) => name === `pm-${file}` || name.startsWith(`pm-${file}-`))
  return component === undefined ? undefined : { component, part: name.slice(`pm-${component}-`.length) }
}

/** Where a text may end early, by the nearest component around it. */
function endOf(element: Element): "nowhere" | "in its line" | "after some lines" {
  let owner: string | undefined
  for (let at: Element | null = element; at; at = at.parentElement) {
    for (const found of [...at.classList].map(partOf)) {
      if (!found) continue
      owner ??= found.component
      if (owner !== found.component) return "nowhere"
      if (owner === SEVERAL_LINES) return at.closest(MAX_LINES) ? "after some lines" : "nowhere"
      if (!Object.hasOwn(ONE_LINE, owner)) return "nowhere"
      const parts = ONE_LINE[owner]
      if (parts === undefined || parts.includes(found.part)) return "in its line"
    }
  }
  return "nowhere"
}

/** Whether what asks for a place of its own finds it here. */
const holdsPlaced = ({ position, transform, translate, scale, rotate }: CSSStyleDeclaration) =>
  position !== "static" || [transform, translate, scale, rotate].some((moved) => moved !== "none")

type Holder = { at: Element; style: CSSStyleDeclaration }

/**
 * What holds an element, from itself outwards, up to the page or to what stands in the window. What
 * lies further out than its own place is asked for goes past the ones in between, which do not cut it.
 */
function holdersOf(element: Element): { holders: Holder[]; isInWindow: boolean } {
  const holders: Holder[] = []
  let isAbsolute = false
  for (let at: Element | null = element; at && at !== document.body; at = at.parentElement) {
    const style = getComputedStyle(at)
    const isPlaced = holdsPlaced(style)
    if (isPlaced || !isAbsolute) holders.push({ at, style })
    // What is open above the page keeps to the window, also where it would move with the page.
    if (style.position === "fixed" || at.matches(":popover-open, dialog:modal"))
      return { holders, isInWindow: true }
    if (isPlaced) isAbsolute = style.position === "absolute"
  }
  return { holders, isInWindow: false }
}

/** The box inside the lines of an element, which is what it cuts off to. */
function innerOf(element: Element, style: CSSStyleDeclaration): Box {
  const { left, top, right, bottom } = boxOf(element)
  return {
    left: left + parseFloat(style.borderLeftWidth),
    top: top + parseFloat(style.borderTopWidth),
    right: right - parseFloat(style.borderRightWidth),
    bottom: bottom - parseFloat(style.borderBottomWidth),
  }
}

const reachesOutAcross = (line: Box, box: Box) =>
  line.left < box.left - LEAST || line.right > box.right + LEAST
const reachesOutDown = (line: Box, box: Box) => line.top < box.top - LEAST || line.bottom > box.bottom + LEAST

/** Whether something of one lies over the other. */
function meets(one: Box, other: Box): boolean {
  const { left, top, right, bottom } = meet(one, other)
  return right - left > LEAST && bottom - top > LEAST
}

const cuts = (overflow: string) => overflow === "hidden" || overflow === "clip"
const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll"

const within = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most)

/**
 * Whether a line begins before the edge at which an element that scrolls begins. Nobody can scroll there:
 * the start of a row that is centred and too long is lost. Such an edge lies on the right when one reads
 * from right to left, and at the other end when the entries stand the other way round.
 */
function isOutOfReach(line: Box, at: Element, box: Box, style: CSSStyleDeclaration): boolean {
  const { overflowX, overflowY, direction } = style
  const isTurned = (way: string) => style.display.endsWith("flex") && style.flexDirection === way
  const isFromRight = (direction === "rtl") !== isTurned("row-reverse")
  const across = isFromRight ? line.right - (box.right - at.scrollLeft) : box.left - at.scrollLeft - line.left
  const down = isTurned("column-reverse")
    ? line.bottom - (box.bottom - at.scrollTop)
    : box.top - at.scrollTop - line.top
  return (scrolls(overflowX) && across > LEAST) || (scrolls(overflowY) && down > LEAST)
}

/**
 * What an area that scrolls takes of the page. With a negative margin it reaches further out, so that it does
 * not cut off the focus line of an entry, and shows a piece of its content there too.
 */
function placeOf(box: Box, style: CSSStyleDeclaration): Box {
  const out = (margin: string) => Math.max(0, -parseFloat(margin))
  return {
    left: box.left + out(style.marginLeft),
    top: box.top + out(style.marginTop),
    right: box.right - out(style.marginRight),
    bottom: box.bottom - out(style.marginBottom),
  }
}

/** Where a line stands once the user has scrolled to it. */
const scrolledTo = (line: Box, box: Box, style: CSSStyleDeclaration): Box => ({
  ...line,
  ...(scrolls(style.overflowX) && {
    left: within(line.left, box.left, box.right),
    right: within(line.right, box.left, box.right),
  }),
  ...(scrolls(style.overflowY) && {
    top: within(line.top, box.top, box.bottom),
    bottom: within(line.bottom, box.top, box.bottom),
  }),
})

/** What is left of a line where something cuts it off. */
const cutTo = (line: Box, box: Box, style: CSSStyleDeclaration): Box =>
  meet(line, {
    ...(cuts(style.overflowX) ? { left: box.left, right: box.right } : { left: -Infinity, right: Infinity }),
    ...(cuts(style.overflowY) ? { top: box.top, bottom: box.bottom } : { top: -Infinity, bottom: Infinity }),
  })

/** A length of a computed style, such as `calc(100% - 12px)`, where all of it is `whole` long. */
function lengthOf(text: string, whole: number): number {
  const terms = text.matchAll(/([+-]?)\s*(\d*\.?\d+(?:e[+-]?\d+)?)(px|%)/g)
  return [...terms].reduce((sum, [, sign, amount, unit]) => {
    const length = (Number(amount) * (unit === "%" ? whole : 100)) / 100
    return sign === "-" ? sum - length : sum + length
  }, 0)
}

/** What a `clip-path: inset(…)` leaves of an element. No other shape is known, and it then cuts nothing. */
function clipOf(element: Element, { clipPath }: CSSStyleDeclaration): Box | undefined {
  const sides = /^inset\((.+?)(?: round .+)?\)$/.exec(clipPath)?.[1]?.match(/calc\([^)]*\)|\S+/g)
  if (!sides) return undefined
  const box = boxOf(element)
  const [width, height] = [box.right - box.left, box.bottom - box.top]
  const [top, right = top, bottom = top, left = right] = sides as [string, ...string[]]
  return {
    left: box.left + lengthOf(left, width),
    top: box.top + lengthOf(top, height),
    right: box.right - lengthOf(right, width),
    bottom: box.bottom - lengthOf(bottom, height),
  }
}

/** Whether one sees its edges: a fill, a line or a shadow. */
const isBox = (style: CSSStyleDeclaration) =>
  !isClear(style.backgroundColor) ||
  style.backgroundImage !== "none" ||
  style.boxShadow !== "none" ||
  [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].some(
    (width) => parseFloat(width) > 0,
  )

/** Whether its lines can end with an ellipsis. The texts in a flex box stand in boxes of their own. */
const holdsLines = ({ display }: CSSStyleDeclaration) =>
  ["block", "inline-block", "flow-root", "list-item", "table-cell"].includes(display)

const isInline = ({ display }: CSSStyleDeclaration) => display === "inline" || display === "contents"

/** Whether a line lies over what stands beside an element. What is placed on its own does not stand there. */
const isOverNeighbour = (line: Box, at: Element) =>
  [...(at.parentElement?.children ?? [])].some(
    (other) =>
      other !== at &&
      isDrawn(other) &&
      isShown(other) &&
      !["absolute", "fixed"].includes(getComputedStyle(other).position) &&
      meets(line, boxOf(other)),
  )

/**
 * Whether a line that reaches out of an element takes the place of something else. On a page something may
 * stand there although nothing does in this example. In an area that scrolls, a row may be longer than
 * what holds it, as long as it lies over nothing.
 */
function takesPlace(line: Box, at: Element, outside: Holder[]): boolean {
  const box = boxOf(at)
  const canScroll = (along: "overflowX" | "overflowY") => outside.some(({ style }) => scrolls(style[along]))
  return (
    (reachesOutAcross(line, box) && !canScroll("overflowX")) ||
    (reachesOutDown(line, box) && !canScroll("overflowY")) ||
    isOverNeighbour(line, at)
  )
}

/** What the window shows of the page. To what lies below it, the user can scroll. */
const windowOf = (isInWindow: boolean): Box => ({
  left: 0,
  right: document.documentElement.clientWidth,
  top: isInWindow ? 0 : -scrollY,
  bottom: isInWindow ? innerHeight : Infinity,
})

/** A text that somebody sees: what of its lines is in sight, and why it is not there as a whole. */
type Look = {
  text: Text
  seen: Box[]
  cut: string | undefined
  /** The area around it that scrolls, and where its lines stand there, also those out of sight. */
  area: Element | undefined
  inArea: Box[]
}

/** How a text can be seen, or null when nobody sees it at all. */
function lookAt(text: Text): Look | null {
  const { element, lines } = text
  let { fault } = text
  const { holders, isInWindow } = holdersOf(element)
  const end = endOf(element)
  let seen = lines
  /** Whether the text stands in the lines of the holder itself, and not in those of a box inside it. */
  let isOwnLine = true
  /** What was placed on its own may stand over the edge of what it belongs to. */
  let isLoose = false
  /** Said only when nothing cuts it, which explains more. */
  let place: string | undefined
  let area: Element | undefined
  let inArea: Box[] | undefined
  for (const [index, { at, style }] of holders.entries()) {
    if (isClippedAway(style)) return null
    const clip = clipOf(at, style)
    if (clip) {
      const left = seen.map((line) => meet(line, clip)).filter(hasArea)
      if (left.length === 0) return null
      if (seen.some((line) => reachesOutAcross(line, clip) || reachesOutDown(line, clip)))
        fault ??= "is cut by a clip-path"
      seen = left
    }
    if (!isInline(style)) {
      const inner = innerOf(at, style)
      const isCutting = cuts(style.overflowX) || cuts(style.overflowY)
      const isScrolling = scrolls(style.overflowX) || scrolls(style.overflowY)
      // Folded up on purpose, as the content of something that is closed, or squeezed to nothing.
      if ((isCutting || isScrolling) && !hasArea(inner)) return null
      if (!area && isScrolling) [area, inArea] = [at, seen]
      if (seen.some((line) => isOutOfReach(line, at, inner, style)))
        fault ??= "begins where nobody can scroll to"
      seen = seen.map((line) => scrolledTo(line, placeOf(inner, style), style))
      if (cuts(style.overflowX) && seen.some((line) => reachesOutAcross(line, inner))) {
        const isMarked = isOwnLine && holdsLines(style) && style.textOverflow.includes("ellipsis")
        const endsWell = isMarked && end !== "nowhere"
        if (!endsWell) fault ??= "is cut at its side"
      }
      if (cuts(style.overflowY) && seen.some((line) => reachesOutDown(line, inner))) {
        const endsWell = style.webkitLineClamp !== "none" && end === "after some lines"
        if (!endsWell) fault ??= "is cut above or below"
      }
      seen = seen.map((line) => cutTo(line, inner, style)).filter(hasArea)
      const box = boxOf(at)
      const out = isLoose
        ? []
        : seen.filter((line) => reachesOutAcross(line, box) || reachesOutDown(line, box))
      if (out.length > 0 && isBox(style)) fault ??= "sticks out of what it is drawn on"
      if (out.some((line) => takesPlace(line, at, holders.slice(index + 1))))
        place ??= "reaches out of its place"
      isOwnLine = false
    }
    isLoose ||= style.position === "absolute" || style.position === "fixed"
  }
  const page = windowOf(isInWindow)
  if (seen.some((line) => reachesOutAcross(line, page) || reachesOutDown(line, page)))
    fault ??= "leaves the window"
  return { text, seen, cut: fault ?? place, area, inArea: inArea ?? seen }
}

const tidy = (text: string) => text.replace(/\s+/g, " ").trim()

/** The nearest element that has a box. One with `display: contents` has none and is shown all the same. */
function boxed(element: Element): Element {
  let at = element
  while (at.parentElement && getComputedStyle(at).display === "contents") at = at.parentElement
  return at
}

/** A line of a text, without what the font adds above and below it. That may lie outside and is empty. */
function lineOf({ left, top, right, bottom }: DOMRect, style: CSSStyleDeclaration): Box {
  const extra = Math.max(0, bottom - top - parseFloat(style.lineHeight)) / 2 || 0
  return { left, right, top: top + extra, bottom: bottom - extra }
}

const FIELDS =
  "textarea, input:not([type=button], [type=submit], [type=reset], [type=checkbox], [type=radio], [type=range], [type=color], [type=file], [type=image], [type=hidden])"

/** Why a field does not show its text. A longer one can be reached with the arrow keys. */
function faultIn(field: HTMLInputElement | HTMLTextAreaElement): string | undefined {
  const style = getComputedStyle(field)
  if (field instanceof HTMLTextAreaElement)
    return cuts(style.overflowY) && field.scrollHeight > field.clientHeight + LEAST
      ? "is cut above or below"
      : undefined
  if (field.clientHeight < parseFloat(style.lineHeight) - LEAST) return "is cut above or below"
  if (field.value !== "") return undefined
  const ruler = document.createElement("canvas").getContext("2d")!
  ruler.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  ruler.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing
  const room = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
  return ruler.measureText(field.placeholder).width > room + LEAST ? "is cut at its side" : undefined
}

/** Every text that is drawn on the page, in its order, and behind them those of the fields. */
function textsOnPage(): Text[] {
  const texts: Text[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  while (walker.nextNode()) {
    const node = walker.currentNode as globalThis.Text
    const element = node.parentElement!
    const words = tidy(node.data)
    if (words === "" || !isShown(boxed(element))) continue
    range.selectNodeContents(node)
    const style = getComputedStyle(element)
    const lines = [...range.getClientRects()].filter(hasArea).map((line) => lineOf(line, style))
    if (lines.length > 0) texts.push({ words, node, element, lines })
  }
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS)) {
    const words = tidy(field.value || field.placeholder)
    if (words === "" || !isDrawn(field) || !isShown(field)) continue
    const fault = faultIn(field)
    texts.push({
      words,
      node: field,
      element: field,
      lines: [innerOf(field, getComputedStyle(field))],
      ...(fault !== undefined && { fault }),
    })
  }
  return texts
}

/** Every text that somebody sees. */
const looks = (texts: Text[]): Look[] => texts.map(lookAt).filter((look) => look !== null)

/** What `ask` finds while a rule of its own holds on the page. It is gone before the page gets its turn. */
function underRule<Result>(rule: string, ask: () => Result): Result {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(rule)
  document.adoptedStyleSheets.push(sheet)
  const found = ask()
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((one) => one !== sheet)
  return found
}

/** What `ask` finds on the page for a user with the usual text size. */
const atUsualSize = <Result>(ask: () => Result): Result =>
  // Else a size that has a transition would only begin to move there.
  underRule("*, ::before, ::after { transition: none !important }", () => {
    const { style } = document.documentElement
    style.setProperty("font-size", "100%", "important")
    const found = ask()
    // Back again before anything on the page gets its turn, so nothing of it notices.
    style.removeProperty("font-size")
    document.body.getBoundingClientRect()
    return found
  })

type Heights = { size: number; line: number }

const heightsOf = ({ element }: Text): Heights => {
  const { fontSize, lineHeight } = getComputedStyle(element)
  return { size: parseFloat(fontSize), line: parseFloat(lineHeight) }
}

/** What of a text is no `scale` times as large as it is for a user with the usual size. */
function stillnessOf(text: Text, usual: Heights, scale: number): string | undefined {
  const { size, line } = heightsOf(text)
  const least = scale - 0.01
  if (size < usual.size * least) return "does not grow with the text size"
  // A line height of `normal` is no number, and grows with the font.
  return line < usual.line * least ? "has lines that do not grow with the text size" : undefined
}

/**
 * The icons of the kit and its Spinners, with what each is called. An icon has no class of its own, and is
 * known by its first line. What else an application draws is its own affair.
 */
function drawings(): { element: Element; name: string }[] {
  const icons = new Map(Object.entries(iconPaths).map(([name, paths]) => [paths.join(), name]))
  return [...document.querySelectorAll("svg, .pm-spinner")].flatMap((element) => {
    const lines = [...element.querySelectorAll("path")].map((path) => path.getAttribute("d"))
    const icon = icons.get(lines.join())
    const name = icon !== undefined ? `the icon ${icon}` : "a Spinner"
    return icon !== undefined || element.matches(".pm-spinner") ? [{ element, name }] : []
  })
}

const widthOf = (element: Element) => parseFloat(getComputedStyle(element).width)

/** Where a drawing stands. The box around one that turns is larger than the drawing. */
function drawnBox(element: Element): Box {
  const { left, top, right, bottom } = boxOf(element)
  const { width, height } = getComputedStyle(element)
  const across = Math.max(0, right - left - parseFloat(width)) / 2 || 0
  const down = Math.max(0, bottom - top - parseFloat(height)) / 2 || 0
  return { left: left + across, top: top + down, right: right - across, bottom: bottom - down }
}

/** Whether a box lies over words that stand beside an element without one of their own. */
function isOverWords(box: Box, at: Element): boolean {
  const range = document.createRange()
  return [...(at.parentElement?.childNodes ?? [])].some((node) => {
    if (!(node instanceof globalThis.Text) || tidy(node.data) === "") return false
    range.selectNodeContents(node)
    return [...range.getClientRects()].some((line) => meets(box, line))
  })
}

/** Whether a drawing is larger than what holds it, and is seen over what stands beside that. */
function reachesOver(element: Element): boolean {
  if (!isDrawn(element) || !isShown(element)) return false
  let box = drawnBox(element)
  for (const { at, style } of holdersOf(element).holders) {
    // What is placed on its own may stand over something, such as the corner of a picture.
    if (style.position === "absolute" || style.position === "fixed") return false
    if (at !== element && !isInline(style)) {
      const inner = innerOf(at, style)
      // In an area that scrolls, only what is in sight there can lie over something outside.
      box = cutTo(scrolledTo(box, placeOf(inner, style), style), inner, style)
      if (!hasArea(box)) return false
      const own = boxOf(at)
      const reachesOut = reachesOutAcross(box, own) || reachesOutDown(box, own)
      if (reachesOut && (isOverNeighbour(box, at) || isOverWords(box, at))) return true
    }
  }
  return false
}

/** An icon that grows at most this many times as much as the text does no more than round. */
const MORE = 1.05

/** What is wrong with a drawing that is `width` wide, and `usual` for a user with the usual text size. */
function faultOfDrawing(element: Element, width: number, usual: number, scale: number): string | undefined {
  if (width < usual * (scale - 0.01)) return "does not grow with the text size"
  if (width > usual * scale * MORE) return "grows more than the text"
  return reachesOver(element) ? "is larger than its part and lies over what stands beside it" : undefined
}

/** What an element is called: the name of its part, else its class or its tag. */
const nameOf = (element: Element) =>
  (element as HTMLElement).dataset["part"] ?? element.classList[0] ?? element.localName

/**
 * Whatever reaches out of the window at its sides, by the outermost element that does, and of what stands
 * in the window also above and below.
 */
function outOfWindow(): string[] {
  const room = document.documentElement.clientWidth
  const found: Element[] = []
  const faults: string[] = []
  for (const element of document.body.querySelectorAll("*")) {
    if (found.some((one) => one.contains(element)) || !isDrawn(element) || !isShown(element)) continue
    let box = boxOf(element)
    const { holders, isInWindow } = holdersOf(element)
    for (const { at, style } of holders)
      if (at !== element && !isInline(style) && style.overflowX !== "visible")
        box = meet(box, innerOf(at, style))
    if (box.right <= box.left) continue
    const isWide = reachesOutAcross(box, windowOf(isInWindow))
    if (!isWide && !(isInWindow && hasArea(box) && reachesOutDown(box, windowOf(true)))) continue
    found.push(element)
    const width = Math.round(box.right - box.left)
    faults.push(
      `${nameOf(element)} reaches out of the window${isWide ? `: it is ${width} wide in ${room}` : " above or below"}`,
    )
  }
  const { scrollWidth } = document.documentElement
  if (faults.length === 0 && scrollWidth > room)
    faults.push(`the page is ${scrollWidth} wide in a window of ${room}`)
  return faults
}

/** A script reads places in whole px, so what it puts over a text may miss an edge of it by as much. */
const WHOLE = 1

/** Whether a text says the same as a label and no screen reader hears it beside that, as in a pill. */
const isCopyOf = (copy: Text, label: Text) =>
  copy.words === label.words && copy.element.closest("[aria-hidden=true]")?.contains(label.element) === false

/** Whether a copy lies over all of a label, also where both are out of sight. */
const covers = (copy: Look, label: Look) =>
  label.inArea.every((line) =>
    copy.inArea.some(
      ({ left, top, right, bottom }) =>
        left - line.left <= WHOLE &&
        top - line.top <= WHOLE &&
        line.right - right <= WHOLE &&
        line.bottom - bottom <= WHOLE,
    ),
  )

/** What `ask` finds while `thereIn` sees all that is drawn. It would leave out what takes no pointer. */
const withAllThere = <Result>(ask: () => Result): Result =>
  underRule("* { pointer-events: auto !important }", ask)

/** What lies in the middle of a box, from the top down. */
const thereIn = ({ left, top, right, bottom }: Box) =>
  document.elementsFromPoint((left + right) / 2, (top + bottom) / 2).filter(isShown)

function isFilled(element: Element): boolean {
  const { backgroundColor, backgroundImage } = getComputedStyle(element)
  return !isClear(backgroundColor) || backgroundImage !== "none"
}

/** Whether something filled stands around one of them and not around the other, as an open panel does. */
function isBehind(one: Element, other: Element): boolean {
  for (let at: Element | null = one; at && !at.contains(other); at = at.parentElement)
    if (isFilled(at)) return true
  return false
}

/** Whether something filled lies between them where they meet, such as the fill of a panel beside its texts. */
function isBetween(one: Element, other: Element, where: Box): boolean {
  const there = thereIn(where)
  const [top, bottom] = [there.indexOf(boxed(one)), there.indexOf(boxed(other))].sort((a, b) => a - b)
  return top! >= 0 && there.slice(top, bottom).some(isFilled)
}

/** Whether one text lies on the other, so that both are seen in the same place. */
function lieOverEachOther(one: Look, other: Look): boolean {
  if (one.area !== other.area || isCopyOf(one.text, other.text) || isCopyOf(other.text, one.text))
    return false
  const [here, there] = [one.text.element, other.text.element]
  if (isBehind(here, there) || isBehind(there, here)) return false
  return one.inArea.some((line) =>
    other.inArea.some((under) => meets(line, under) && !isBetween(here, there, meet(line, under))),
  )
}

/** Every two texts of which one lies on the other. A field shows its text somewhere in its box. */
function piles(looks: Look[]): string[] {
  const all = looks.filter(({ text }) => text.node instanceof globalThis.Text)
  return all.flatMap((one, index) =>
    all
      .slice(index + 1)
      .filter((other) => lieOverEachOther(one, other))
      .map((other) => `the texts "${one.text.words}" and "${other.text.words}" lie over each other`),
  )
}

/** What of the page has no room, when its text is `scale` times as large as usual. */
export function faultsOfTexts(scale: number): string[] {
  const seen = looks(textsOnPage())
  const usual = atUsualSize(() => ({
    heights: seen.map(({ text }) => heightsOf(text)),
    seen: looks(textsOnPage()),
  }))
  // Not the box on the screen, because a Spinner that enters has a scale.
  const drawn = drawings().map((one) => ({ ...one, width: widthOf(one.element) }))
  const widths = atUsualSize(() => drawn.map(({ element }) => widthOf(element)))
  const misdrawn = drawn.flatMap(({ element, name, width }, index) => {
    const fault = faultOfDrawing(element, width, widths[index]!, scale)
    return fault === undefined ? [] : [`${name} ${fault}`]
  })
  const nodes = new Set(seen.map(({ text }) => text.node))
  const gone = usual.seen.filter(({ text }) => !nodes.has(text.node))
  const whole = seen.filter(({ cut }) => cut === undefined)
  // The pill of Tabs and of a Toggle Group is a window onto the labels in a second colour. No screen
  // reader hears these, and each label stands below them as a whole.
  const isCopy = (text: Text) => whole.some((label) => isCopyOf(text, label.text))
  const faults = [
    ...seen.map(({ text, cut }, index) => ({
      text,
      fault: stillnessOf(text, usual.heights[index]!, scale) ?? (isCopy(text) ? undefined : cut),
    })),
    ...gone.map(({ text }) => ({ text, fault: isCopy(text) ? undefined : "is gone" })),
  ].flatMap(({ text, fault }) => (fault === undefined ? [] : [`the text "${text.words}" ${fault}`]))
  // A text that has left its place is named already.
  return [...new Set([...faults, ...misdrawn, ...withAllThere(() => piles(whole)), ...outOfWindow()])]
}

/** A text that somebody sees, or a name that a screen reader says instead of what is drawn. */
export type Shown = {
  kind: "text" | "name"
  words: string
  /** The colour of a text, and the nearest fill of what stands around it. */
  color: string
  around: string
  /**
   * The fill that one sees behind it. It may be that of something else which lies there, such as a pill.
   * Of a text that is out of sight, or inert behind a dialog, nobody can tell.
   */
  on?: string
  /** Why it is not there as a whole. */
  cut?: string
}

/** The first fill of these elements. */
const fillOf = (elements: Element[]) =>
  elements.map((one) => getComputedStyle(one).backgroundColor).find((color) => !isClear(color)) ?? "nothing"

function fillAround(element: Element): string {
  const all: Element[] = []
  for (let at: Element | null = element; at; at = at.parentElement) all.push(at)
  return fillOf(all)
}

/** The fill that one sees behind a text, or nothing when it is not in sight. */
function fillSeen({ text: { element }, seen: [line] }: Look): string | undefined {
  const there = line ? thereIn(line) : []
  const at = there.indexOf(boxed(element))
  return at < 0 ? undefined : fillOf(there.slice(at))
}

/**
 * Every text of the page and every name. A label that stands a second time in a pill counts once, in the
 * colours of the copy when that lies over it.
 */
export const textsShown = (): Shown[] => withAllThere(shownNow)

function shownNow(): Shown[] {
  const all = looks(textsOnPage())
  // What a pill does not show of its copies is cut off.
  const copies = all.filter((copy) =>
    all.some((label) => isCopyOf(copy.text, label.text) && (copy.cut !== undefined || covers(copy, label))),
  )
  const texts = all
    .filter((look) => !copies.includes(look))
    .map((look): Shown => {
      const top = copies.find((copy) => isCopyOf(copy.text, look.text) && covers(copy, look)) ?? look
      const { element } = top.text
      const on = fillSeen(top)
      const { cut } = look
      return {
        kind: "text",
        words: look.text.words,
        color: getComputedStyle(element).color,
        around: fillAround(element),
        ...(on !== undefined && { on }),
        ...(cut !== undefined && { cut }),
      }
    })
  const names = [...document.querySelectorAll("[aria-label], img[alt]")]
    .filter((element) => isDrawn(element) && isShown(element) && !element.closest("[aria-hidden=true]"))
    .map((element): Shown => {
      const words = tidy(element.getAttribute("aria-label") ?? element.getAttribute("alt") ?? "")
      return { kind: "name", words, color: "", around: "" }
    })
  return [...texts, ...names.filter(({ words }) => words !== "")]
}

/** How often one movement may lead to the next one. */
const ROUNDS = 100

/**
 * Brings whatever the stylesheet moves to its end, on a page whose clock is the one of the browser. A
 * colour that a text takes from what is around it may begin to move when that has ended. A movement
 * without an end goes on, and one that is paused waits for a script.
 */
export function endMotion(): void {
  const isMoving = ({ playState, effect }: Animation) =>
    playState === "running" && Number.isFinite(effect?.getComputedTiming().endTime)
  for (let round = 0; round < ROUNDS; round++) {
    const moving = document.getAnimations().filter(isMoving)
    if (moving.length === 0) return
    for (const animation of moving) animation.finish()
  }
}
