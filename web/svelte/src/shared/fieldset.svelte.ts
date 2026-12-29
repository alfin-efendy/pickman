// Whether a <fieldset> of the application disables a control. HTML then disables all buttons in it, and tells
// no component of that.
//
//   const fieldset = fieldsetAround()
//   const isOff = $derived(disabled || fieldset.isDisabled)
//   <button disabled={isOff} {@attach fieldset.watches}>

import type { Attachment } from "svelte/attachments"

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

/** Call it while the component starts. */
export function fieldsetAround(): FieldsetAround {
  let isDisabled = $state(false)
  return {
    watches(element) {
      const all = fieldsetsAround(element)
      const look = () => void (isDisabled = all.some((fieldset) => disables(fieldset, element)))
      look()
      const changes = new MutationObserver(look)
      for (const fieldset of all)
        changes.observe(fieldset, { attributeFilter: ["disabled"], childList: true })
      return () => changes.disconnect()
    },
    get isDisabled() {
      return isDisabled
    },
  }
}
