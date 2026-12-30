// What a press on a label does to its control: for a Label, and for the label of a Field.
//
//   <label {@attach leadsTo(() => theControl(), () => disabled)}>

import type { Attachment } from "svelte/attachments"
import { on } from "svelte/events"

import { heldPress, isOff, nameOf, ownIdOf, type Target } from "./held-press"

/** Nobody has used a key, so the control shows no focus line. */
const BY_PRESS = { focusVisible: false } as FocusOptions

/**
 * The browser presses the control by itself, which is right for a Checkbox and a Switch, and gives the focus
 * to a field. Everything else only gets the focus: a group at its entry in the order of Tab, and a button
 * without being pressed. `event` is the `click` on the label.
 */
function pressFromLabel(event: MouseEvent, control: HTMLElement | null): void {
  if (!control || control.matches("[role=checkbox], [role=switch], input, textarea, select")) return
  event.preventDefault()
  const isGroup = control.matches("[role=radiogroup], [role=group], [role=tablist]")
  const entry = isGroup ? control.querySelector<HTMLElement>("[tabindex='0']:enabled") : control
  entry?.focus(BY_PRESS)
}

/**
 * Leads a press on a label to the control that `find` gives, which may be another one each time. It does nothing while
 * `isDisabled` says so, nor when the control was disabled or was another one at any time since the press began.
 */
export function leadsTo(
  find: (label: HTMLElement) => HTMLElement | null,
  isDisabled: () => boolean,
): Attachment<HTMLElement> {
  return (label) => {
    function controlOf(at: Element): Target | undefined {
      const control = find(label)
      if (isDisabled() || !label.contains(at) || (control && isOff(control))) return undefined
      const id = control && ownIdOf(control)
      return id ? [label, control, id] : [label, control, nameOf(label), control && nameOf(control)]
    }
    const press = heldPress(label, controlOf)
    const end = on(label, "click", (event) => {
      const now = controlOf(label)
      if (now && press.allows(event, now)) pressFromLabel(event, find(label))
      else event.preventDefault()
    })
    return () => {
      end()
      press.end()
    }
  }
}
