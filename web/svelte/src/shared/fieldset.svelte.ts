// Whether a <fieldset> of the application disables a control. HTML then disables all buttons in it, and tells
// no component of that.
//
//   const fieldset = fieldsetAround()
//   const isOff = $derived(disabled || fieldset.isDisabled)
//   <button {disabled} {@attach fieldset.watches}>
//
// The attribute says only what the application does: the browser knows of the fieldset by itself, also before a
// script runs. What looks disabled, takes a press or is a link goes by `isOff`.

import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

import { isShadow } from "./roots"

export type FieldsetAround = {
  /** For any element of the control. */
  readonly watches: Attachment
  readonly isDisabled: boolean
}

function fieldsetsAround(element: Element): HTMLFieldSetElement[] {
  const next = element.parentElement?.closest("fieldset")
  return next ? [next, ...fieldsetsAround(next)] : []
}

/** Its first legend stays as it is, as HTML has it. */
const disables = (fieldset: HTMLFieldSetElement, element: Element) =>
  fieldset.disabled && !fieldset.querySelector(":scope > legend")?.contains(element)

/** Finds the controls in a part of the page that has changed. */
const WATCHED = "data-hears-fieldset"

// A fieldset can be disabled and enabled again before the observer runs. Then nothing has to change its
// look, but a press that was on its way is still lost, also on an entry of a group.
const stops = new WeakMap<Element, () => void>()

export function onFieldsetStop(element: Element, stop: () => void): () => void {
  stops.set(element, stop)
  return () => void stops.delete(element)
}

function stopHeldPress(fieldset: Element) {
  const legend = fieldset.querySelector(":scope > legend")
  for (const control of fieldset.querySelectorAll("[data-pressable]"))
    if (!legend?.contains(control)) stops.get(control)?.()
}

/** All controls in one document or shadow root. They share one observer, so a page of many hears a change once. */
type Watch = {
  readonly looks: Map<Element, () => void>
  /** One that stands nowhere may come back in a root that nobody here can see. */
  readonly away: ResizeObserver
  /** An inline link without a stylesheet gives no size. */
  readonly links: IntersectionObserver
  readonly observer: MutationObserver
}

const watches = new WeakMap<Node, Watch>()

function watchOf(root: Node): Watch {
  const known = watches.get(root)
  if (known) return known
  const looks = new Map<Element, () => void>()
  function returned(changes: readonly { target: Element }[]) {
    for (const { target } of changes) if (placeOf(target)) looks.get(target)?.()
  }
  const away = new ResizeObserver(returned)
  const links = new IntersectionObserver(returned)
  const observer = new MutationObserver((changes) => {
    const turned = new Set<Element>()
    for (const { type, target } of changes) {
      if (
        type !== "attributes" ||
        !isElement(target) ||
        !isFieldset(target) ||
        target.hasAttribute("disabled")
      )
        continue
      if (turned.has(target)) stopHeldPress(target)
      turned.add(target)
    }
    const places = new Set(changes.flatMap(placesOf))
    const found = new Set([...places].flatMap((place) => [place, ...place.querySelectorAll(`[${WATCHED}]`)]))
    for (const element of found) looks.get(element)?.()
  })
  observer.observe(root, { subtree: true, childList: true, attributeFilter: ["disabled"] })
  const watch = { looks, away, links, observer }
  watches.set(root, watch)
  return watch
}

const isFieldset = (node: Node) => node.nodeName.toLowerCase() === "fieldset"
const isElement = (node: Node): node is Element => node.nodeType === node.ELEMENT_NODE

/** Where a change can disable a control or enable it: in what was moved, and in a fieldset that is another one now. */
function placesOf({ type, target, addedNodes, removedNodes }: MutationRecord): Element[] {
  const itself = isFieldset(target) ? [target as Element] : []
  if (type === "attributes") return itself
  const moved = [...addedNodes, ...removedNodes].filter(isElement)
  // Another legend may be the first one now.
  return moved.some((one) => one.localName === "legend") ? [...moved, ...itself] : moved
}

/** The document or the shadow root in which an element stands, if any. */
function placeOf(element: Element): Node | undefined {
  const root = element.getRootNode()
  // What is off the page may be a link, which has a `host` too.
  return !isElement(root) && (root === element.ownerDocument || isShadow(root)) ? root : undefined
}

/** Calls `look` when what stands around an element may have changed. Gives what ends that. */
function watch(element: Element, look: () => void): () => void {
  let roots: readonly Node[] = []

  function settle() {
    look()
    const place = placeOf(element)
    // One that stands nowhere comes back to where it was last, or to its page.
    const next = place ? [place] : [...new Set([...roots, element.ownerDocument])]
    for (const root of next) {
      const { looks, away, links } = watchOf(root)
      looks.set(element, settle)
      // The return to another shadow root changes neither of these trees. Its first layout tells us instead.
      if (place) {
        away.unobserve(element)
        links.unobserve(element)
      } else {
        away.observe(element, { box: "border-box" })
        if (element.localName === "a") links.observe(element)
      }
    }
    leave(roots.filter((root) => !next.includes(root)))
    roots = next
  }

  function leave(from: readonly Node[]) {
    for (const root of from) {
      const { looks, away, links, observer } = watchOf(root)
      looks.delete(element)
      away.unobserve(element)
      links.unobserve(element)
      if (looks.size > 0) continue
      links.disconnect()
      away.disconnect()
      observer.disconnect()
      watches.delete(root)
    }
  }

  element.setAttribute(WATCHED, "")
  settle()
  // A script may click a link in the same turn as a move, before either observer. HTML disables only buttons.
  const click = element.localName === "a" ? on(element, "click", settle, { capture: true }) : undefined
  return () => {
    click?.()
    leave(roots)
  }
}

/** Call it while the component starts. */
export function fieldsetAround(): FieldsetAround {
  let isDisabled = $state(false)
  return {
    watches: (element) =>
      watch(element, () => {
        isDisabled = fieldsetsAround(element).some((fieldset) => disables(fieldset, element))
      }),
    get isDisabled() {
      return isDisabled
    },
  }
}
