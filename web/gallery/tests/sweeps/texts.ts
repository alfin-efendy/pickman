// Runs in a page and reads the texts that somebody sees there: which of them are cut or have no room, as
// they may be when the user wants a larger text, and in which colours they stand.

import { COMPONENTS } from "../../../../tools/contracts/names"
import { boxOf, hasArea, isClear, isClippedAway, isDrawn, isShown, meet, type Box } from "../runner/parts"

/**
 * The components whose texts stand in one line and may end with an ellipsis, by the names of their files:
 * section 1 of docs/specs/2026-12-26-ui-kit-foundation/contracts/components.md names them. Where only one
 * part is meant, it stands behind the name: the open list of a Select wraps its rows.
 */
const ONE_LINE: { [component: string]: string | undefined } = {
  button: undefined,
  toggle: undefined,
  "toggle-group": undefined,
  tabs: "tab",
  badge: undefined,
  "dropdown-menu": "row",
  select: "trigger",
}

/** The component whose option `maxLines` lets a text of several lines end with an ellipsis. */
const SEVERAL_LINES = "typography"

/** Less than this is rounding, and nobody sees it. */
const LEAST = 0.5

type Text = {
  words: string
  /** What the text stands in: an element, or a field that shows it. */
  element: Element
  /** The lines that its letters stand in. Of a field, its box. */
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
      if (owner === SEVERAL_LINES) return "after some lines"
      if (!Object.hasOwn(ONE_LINE, owner)) return "nowhere"
      const part = ONE_LINE[owner]
      if (part === undefined || part === found.part) return "in its line"
    }
  }
  return "nowhere"
}

/** Whether what asks for a place of its own finds it here. */
const holdsPlaced = ({ position, transform, translate, scale, rotate }: CSSStyleDeclaration) =>
  position !== "static" || [transform, translate, scale, rotate].some((moved) => moved !== "none")

type Holder = { at: Element; style: CSSStyleDeclaration }

/**
 * What holds an element, from itself outwards, up to the page or to what is placed in the window. What
 * lies further out than its own place is asked for goes past the ones in between, which do not cut it.
 */
function holdersOf(element: Element): { holders: Holder[]; isInWindow: boolean } {
  const holders: Holder[] = []
  let isAbsolute = false
  for (let at: Element | null = element; at && at !== document.body; at = at.parentElement) {
    const style = getComputedStyle(at)
    const isPlaced = holdsPlaced(style)
    if (isPlaced || !isAbsolute) holders.push({ at, style })
    if (style.position === "fixed") return { holders, isInWindow: true }
    if (at.matches(":popover-open, dialog:modal")) break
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

const cuts = (overflow: string) => overflow === "hidden" || overflow === "clip"
const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll"

const within = (value: number, least: number, most: number) => Math.min(Math.max(value, least), most)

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

/** What the window shows of the page. To what lies below it, the user can scroll. */
const windowOf = (isInWindow: boolean): Box => ({
  left: 0,
  right: document.documentElement.clientWidth,
  top: isInWindow ? 0 : -scrollY,
  bottom: isInWindow ? innerHeight : Infinity,
})

/** Why a text is not there as a whole. Nothing when it is, and null when nobody sees it at all. */
function cutOf({ element, lines, fault }: Text): string | undefined | null {
  const { holders, isInWindow } = holdersOf(element)
  const end = endOf(element)
  let seen = lines
  /** Whether the text stands in the lines of the holder itself, and not in those of a box inside it. */
  let isOwnLine = true
  /** What was placed on its own may stand over the edge of what it belongs to. */
  let isLoose = false
  for (const { at, style } of holders) {
    if (isClippedAway(style)) return null
    if (!isInline(style)) {
      const inner = innerOf(at, style)
      const isCutting = cuts(style.overflowX) || cuts(style.overflowY)
      // Folded up on purpose, as the content of something that is closed.
      if (isCutting && !hasArea(inner)) return null
      seen = seen.map((line) => scrolledTo(line, inner, style))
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
      if (
        !isLoose &&
        isBox(style) &&
        seen.some((line) => reachesOutAcross(line, box) || reachesOutDown(line, box))
      )
        fault ??= "sticks out of what it is drawn on"
      isOwnLine = false
    }
    isLoose ||= style.position === "absolute" || style.position === "fixed"
  }
  const page = windowOf(isInWindow)
  if (seen.some((line) => reachesOutAcross(line, page) || reachesOutDown(line, page)))
    fault ??= "leaves the window"
  return fault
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
    if (lines.length > 0) texts.push({ words, element, lines })
  }
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS)) {
    const words = tidy(field.value || field.placeholder)
    if (words === "" || !isDrawn(field) || !isShown(field)) continue
    const fault = faultIn(field)
    texts.push({ words, element: field, lines: [boxOf(field)], ...(fault !== undefined && { fault }) })
  }
  return texts
}

/** What of each text is no `scale` times as large as it is for a user with the usual size. */
function stillnessOf(texts: Text[], scale: number): Map<Text, string> {
  const measure = () =>
    texts.map(({ element }) => {
      const { fontSize, lineHeight } = getComputedStyle(element)
      return { size: parseFloat(fontSize), line: parseFloat(lineHeight) }
    })
  const now = measure()
  // Back again before anything on the page gets its turn, so nothing of it notices.
  const { style } = document.documentElement
  style.setProperty("font-size", "100%", "important")
  const usual = measure()
  style.removeProperty("font-size")
  const found = new Map<Text, string>()
  for (const [index, text] of texts.entries()) {
    const { size, line } = now[index]!
    const least = scale - 0.01
    if (size < usual[index]!.size * least) found.set(text, "does not grow with the text size")
    // A line height of `normal` is no number, and grows with the font.
    else if (line < usual[index]!.line * least)
      found.set(text, "has lines that do not grow with the text size")
  }
  return found
}

/** What an element is called: the name of its part, else its class or its tag. */
const nameOf = (element: Element) =>
  (element as HTMLElement).dataset["part"] ?? element.classList[0] ?? element.localName

/** Whatever reaches out of the window at its sides, by the outermost element that does. */
function widerThanWindow(): string[] {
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
    if (box.right <= box.left || !reachesOutAcross(box, windowOf(isInWindow))) continue
    found.push(element)
    const width = Math.round(box.right - box.left)
    faults.push(`${nameOf(element)} reaches out of the window: it is ${width} wide in ${room}`)
  }
  const { scrollWidth } = document.documentElement
  if (faults.length === 0 && scrollWidth > room)
    faults.push(`the page is ${scrollWidth} wide in a window of ${room}`)
  return faults
}

/** What of the page has no room, when its text is `scale` times as large as usual. */
export function faultsOfTexts(scale: number): string[] {
  const all = textsOnPage()
  const still = stillnessOf(all, scale)
  const seen = all.map((text) => ({ text, cut: cutOf(text) })).filter(({ cut }) => cut !== null)
  const whole = new Set(seen.filter(({ cut }) => cut === undefined).map(({ text }) => text.words))
  // The pill of Tabs and of a Toggle Group is a window onto the labels in a second colour. No screen
  // reader hears these, and each label stands below them as a whole.
  const isCopy = ({ element, words }: Text) =>
    element.closest("[aria-hidden=true]") !== null && whole.has(words)
  const faults = seen.flatMap(({ text, cut }) => {
    const fault = still.get(text) ?? (isCopy(text) ? undefined : cut)
    return fault === undefined ? [] : [`the text "${text.words}" ${fault}`]
  })
  return [...new Set([...faults, ...widerThanWindow()])]
}

/** A text that somebody sees, or a name that a screen reader says instead of what is drawn. */
export type Shown = {
  kind: "text" | "name"
  words: string
  /** The colour of a text, and of the nearest fill behind it. */
  color: string
  on: string
  /** Why it is not there as a whole. */
  cut?: string
}

/** The nearest fill that an element stands on. */
function fillBehind(element: Element): string {
  for (let at: Element | null = element; at; at = at.parentElement) {
    const { backgroundColor } = getComputedStyle(at)
    if (!isClear(backgroundColor)) return backgroundColor
  }
  return "nothing"
}

/** Every text of the page and every name. */
export function textsShown(): Shown[] {
  const texts = textsOnPage().flatMap((text): Shown[] => {
    const cut = cutOf(text)
    const { words, element } = text
    const colors = { color: getComputedStyle(element).color, on: fillBehind(element) }
    return cut === null ? [] : [{ kind: "text", words, ...colors, ...(cut !== undefined && { cut }) }]
  })
  const names = [...document.querySelectorAll("[aria-label], img[alt]")]
    .filter((element) => isDrawn(element) && isShown(element))
    .map((element): Shown => {
      const words = tidy(element.getAttribute("aria-label") ?? element.getAttribute("alt") ?? "")
      return { kind: "name", words, color: "", on: "" }
    })
  return [...texts, ...names.filter(({ words }) => words !== "")]
}

/**
 * Brings whatever the stylesheet moves to its end, on a page whose clock is the one of the browser. A
 * colour that is inherited may begin to move when the one above it has ended. A movement without an end
 * goes on, and one that is paused waits for a script.
 */
export function endMotion(): void {
  const running = () =>
    document
      .getAnimations()
      .filter(
        ({ playState, effect }) =>
          playState === "running" && Number.isFinite(effect?.getComputedTiming().endTime),
      )
  for (let round = 0, moving = running(); moving.length > 0 && round < 100; round++, moving = running())
    for (const animation of moving) animation.finish()
}
