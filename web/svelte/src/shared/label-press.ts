// What a press on a label does to its control: for a Label, and for the label of a Field.

/** Nobody has used a key, so the control shows no focus line. */
const BY_PRESS = { focusVisible: false } as FocusOptions

/**
 * The browser presses the control by itself, which is right for a Checkbox and a Switch, and gives the focus
 * to a field. Everything else only gets the focus: a group at its entry in the order of Tab, and a button
 * without being pressed. `event` is the `click` on the label.
 */
export function pressFromLabel(event: MouseEvent, control: HTMLElement | null): void {
  if (!control || control.matches("[role=checkbox], [role=switch], input, textarea, select")) return
  event.preventDefault()
  const isGroup = control.matches("[role=radiogroup], [role=group], [role=tablist]")
  const entry = isGroup ? control.querySelector<HTMLElement>("[tabindex='0']:enabled") : control
  entry?.focus(BY_PRESS)
}
