// Whether anything names a group that may have no `label` of its own.

import type { Attachment } from "svelte/attachments"

import { report } from "../theme/report"

type Named = {
  readonly label?: string | undefined
  /** The label of the Field around it. */
  readonly field?: string | undefined
}

/**
 * For the element with the `id` of the group. A developer hears of a group without a name, once the page
 * around it stands: a Label may name it.
 */
export function reportUnnamed(component: string, names: () => Named): Attachment<HTMLElement> {
  return (element) => {
    const { label, field } = names()
    if (label || field || element.hasAttribute("aria-labelledby")) return
    const root = element.getRootNode() as Document | ShadowRoot
    if (element.id !== "" && root.querySelector(`.pm-label[for="${CSS.escape(element.id)}"]`)) return
    report(component, "it has no label, and no Label or Field names it.")
  }
}
