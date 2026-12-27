// The ears of a case, inside its page: every text that a screen reader says by itself, because it
// changes in a live region.

const LIVE = "[aria-live], [role=status], [role=alert], [role=log], output"

const politeness = (region: Element): string =>
  region.getAttribute("aria-live") ?? (region.getAttribute("role") === "alert" ? "assertive" : "polite")

/** Whether a change says the whole region again. Of a log, or with `aria-live` alone, only what changed. */
const isAtomic = (region: Element): boolean =>
  (region.getAttribute("aria-atomic") ?? String(region.matches("[role=status], [role=alert], output"))) ===
  "true"

/** What each region held the last time: one text, or one for each node in it. */
const known = new Map<Element, Map<Node, string>>()

const said: string[] = []

/** What a node adds to the text around it. */
function textIn(node: Node, isLeftOut: (element: Element) => boolean): string {
  if (node instanceof Text) return node.data
  if (!(node instanceof Element) || isLeftOut(node)) return ""
  if (node.getAttribute("aria-hidden") === "true" || !node.checkVisibility({ visibilityProperty: true }))
    return ""
  const text = node.getAttribute("aria-label") ?? node.getAttribute("alt") ?? textInside(node, isLeftOut)
  return isInLine(node) ? text : ` ${text} `
}

const isInLine = (node: Node) =>
  !(node instanceof Element) || getComputedStyle(node).display.startsWith("inline")

const textInside = (node: Node, isLeftOut: (element: Element) => boolean): string =>
  [...node.childNodes].map((child) => textIn(child, isLeftOut)).join("")

const tidy = (text: string) => text.replace(/\s+/g, " ").trim()

/** The text that a screen reader gets of what stands in an element. */
export const textOf = (element: Element): string =>
  element.closest("[aria-hidden=true]") ? "" : tidy(textInside(element, () => false))

/** The texts of a region, without what a region in it says for itself. */
function textsOf(region: Element): Map<Node, string> {
  if (region.closest("[aria-hidden=true]")) return new Map()
  const isLeftOut = (element: Element) => known.has(element)
  return isAtomic(region)
    ? new Map([[region, textInside(region, isLeftOut)]])
    : new Map([...region.childNodes].map((node) => [node, textIn(node, isLeftOut)]))
}

/** Says what changed. Words that stand in one line are one text, however many nodes hold them. */
function say(texts: Map<Node, string>, before: Map<Node, string> | undefined): void {
  let line = ""
  const end = () => {
    if (tidy(line) !== "") said.push(tidy(line))
    line = ""
  }
  for (const [node, text] of texts) {
    if (text === (before?.get(node) ?? "")) continue
    if (!isInLine(node)) end()
    line += text
    if (!isInLine(node)) end()
  }
  end()
}

/** Compares the regions with what they held before. */
function listen(isAtStart = false): void {
  for (const region of [...known.keys()]) if (!region.isConnected) known.delete(region)
  for (const region of document.querySelectorAll(LIVE)) {
    if (politeness(region) === "off") continue
    const before = known.get(region)
    if (!before) {
      // A region that comes into another one is part of what that one says.
      const around = region.parentElement?.closest(LIVE)
      if (around && known.has(around)) continue
      known.set(region, new Map())
    }
    const texts = textsOf(region)
    known.set(region, texts)
    // A polite region that comes together with its text says nothing: a screen reader hears only what
    // changes in a region that it knows. An assertive one is said at once.
    if (isAtStart || (!before && politeness(region) !== "assertive")) continue
    say(texts, before)
  }
}

/** From now on, what changes is heard. What stands on the page already is not. */
export function startListening(): string[] {
  listen(true)
  new MutationObserver(() => listen()).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  })
  return said
}
