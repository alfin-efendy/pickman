/** What is as wide in a panel as that allows. */
export const FIELDS = [
  "Input",
  "Textarea",
  "Input Group",
  "Field",
  "Field with an Input Group",
  "Field with a Checkbox",
  "Field with a Switch",
  "Field with a Radio Group",
] as const
export type FieldInAPanel = (typeof FIELDS)[number]
