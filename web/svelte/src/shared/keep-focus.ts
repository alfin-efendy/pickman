// Who gets the focus when what had it moves, goes or is disabled: the browser gives it to nobody then, and
// the next key does nothing.
//
//   <div {@attach keepsFocus(() => theEntryInTheOrderOfTab)}>

import type { Attachment } from "svelte/attachments"

/** Whether an element can have the focus where it stands now. */
export const canHaveFocus = (element: HTMLElement): boolean =>
  element.isConnected &&
  !element.matches(":disabled") &&
  !element.closest("[inert]") &&
  element.checkVisibility({ visibilityProperty: true })

const FOCUSABLE =
  "a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]"

/** The first thing in an area that Tab goes to. */
export const firstInOrder = (area: HTMLElement): HTMLElement | undefined =>
  [...area.querySelectorAll<HTMLElement>(FOCUSABLE)].find((one) => isInOrder(one) && canHaveFocus(one))

function isInOrder(element: HTMLElement): boolean {
  // Of the radios with one name, Tab goes to the chosen one alone.
  if (element.matches("input[type=radio]:not(:checked)")) {
    const { form, name } = element as HTMLInputElement
    const all = (form ?? (element.getRootNode() as ParentNode)).querySelectorAll<HTMLInputElement>(
      "input[type=radio]:checked",
    )
    if ([...all].some((one) => one.name === name && name !== "" && one.form === form && canHaveFocus(one)))
      return false
  }
  // A text that can be edited is in the order without a `tabindex`, and the browser names none.
  return element.tabIndex >= 0 || (element.isContentEditable && !element.hasAttribute("tabindex"))
}

/**
 * Scrolls an area, and what scrolls in it, as far as it takes to see an element that stands in it. The page
 * stays where it is, which no browser promises. The element keeps the padding of the area as its distance.
 */
export function bringIntoView(element: HTMLElement, area: HTMLElement): void {
  // An area that is about to grow is drawn smaller than it is.
  const scale = area.getBoundingClientRect().height / area.offsetHeight || 1
  for (let at = element.parentElement; at && area.contains(at); at = at.parentElement) {
    const [room, own] = [at.getBoundingClientRect(), element.getBoundingClientRect()]
    const { paddingTop, paddingBottom } = getComputedStyle(at)
    const above = (room.top - own.top) / scale + parseFloat(paddingTop)
    const below = (own.bottom - room.bottom) / scale + parseFloat(paddingBottom)
    if (above > 0) at.scrollTop -= above
    else if (below > 0) at.scrollTop += below
  }
}

/** What has the focus on the page around an element, or null when nobody has it. */
export function focusedAround(element: Element): Element | null {
  const root = element.getRootNode() as Document | ShadowRoot
  const { activeElement, body } = element.ownerDocument
  const there = root.activeElement ?? activeElement
  return there === body ? null : there
}

/**
 * Keeps the focus in an area when a change of the page takes it from what has it there. An element that only
 * got another place has it back, and else `instead` gets it. The focus line shows if it did before. Who has
 * put the focus elsewhere, or has given it away, is left alone. `arrives` hears who has got it: the browser does
 * not scroll to that, because it would scroll the page too.
 */
export const keepsFocus =
  (
    instead: () => HTMLElement | null | undefined,
    arrives?: (element: HTMLElement) => void,
  ): Attachment<HTMLElement> =>
  (area) => {
    let held: { element: HTMLElement; isLined: boolean } | undefined

    function look(changes: MutationRecord[]) {
      if (!held) return
      const { element, isLined } = held
      const there = focusedAround(area)
      // Somebody else has it.
      if (there !== null && !area.contains(there)) held = undefined
      if (there !== null && there !== element) return
      const canStay = area.contains(element) && canHaveFocus(element)
      // A browser may leave it on what is disabled for a moment, and Firefox does so for good.
      if (there === element && canStay) return
      const wasMoved = changes.some(({ removedNodes }) =>
        [...removedNodes].some((node) => node.contains(element)),
      )
      if (canStay && !wasMoved) return
      const next = canStay ? element : instead()
      // Some browsers never send a blur for a removed element. This is the only handover: if nobody
      // can take it now, a later change to the area must not claim it.
      held = undefined
      next?.focus({ preventScroll: true, focusVisible: isLined } as FocusOptions)
      if (next) arrives?.(next)
    }

    const changes = new MutationObserver(look)
    changes.observe(area, { subtree: true, childList: true, attributes: true })

    function enter({ target }: FocusEvent) {
      const element = target as HTMLElement
      // The user only comes back from another window.
      if (element !== held?.element) held = { element, isLined: element.matches(":focus-visible") }
    }

    function leave() {
      const left = held
      // Chromium tells so too of what is taken out of the page, and before that has happened.
      queueMicrotask(() => {
        look(changes.takeRecords())
        if (held === left && focusedAround(area) !== left?.element) held = undefined
      })
    }

    /** A press ends the line. */
    const press = () => void (held &&= { ...held, isLined: false })

    area.addEventListener("focusin", enter)
    area.addEventListener("focusout", leave)
    area.addEventListener("pointerdown", press)
    return () => {
      // All of the area goes, and with it who could get the focus.
      held = undefined
      changes.disconnect()
      area.removeEventListener("focusin", enter)
      area.removeEventListener("focusout", leave)
      area.removeEventListener("pointerdown", press)
    }
  }
