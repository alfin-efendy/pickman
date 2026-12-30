/** Every control that may stand in a Field, as a-field.svelte calls it. */
export const CONTROLS = [
  "input",
  "textarea",
  "input-group",
  "radio-group",
  "toggle-group",
  "checkbox",
  "switch",
  "toggle",
  "button",
] as const

export type ControlName = (typeof CONTROLS)[number]
