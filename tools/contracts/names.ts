// The 26 components of wave 1, in the order of their names. Every list that the generator writes
// has one section for each of them from the start, so that branches change different lines.

export type Component = {
  /** As a contract writes it, and as the languages build their own names from it: `DropdownMenu`. */
  name: string
  /** The name of its files and folders: `dropdown-menu`. */
  file: string
  /** As people read it: `Dropdown Menu`. */
  title: string
  /** An application calls it, as in `toast({ … })`, and does not place it. */
  called: boolean
}

const TITLES = [
  "Alert Dialog",
  "Badge",
  "Button",
  "Card",
  "Checkbox",
  "Combobox",
  "Dialog",
  "Dropdown Menu",
  "Field",
  "Input",
  "Input Group",
  "Item",
  "Label",
  "Popover",
  "Radio Group",
  "Select",
  "Separator",
  "Spinner",
  "Switch",
  "Tabs",
  "Textarea",
  "Toast",
  "Toggle",
  "Toggle Group",
  "Tooltip",
  "Typography",
]

const CALLED = ["Toast"]

export const COMPONENTS: readonly Component[] = TITLES.map((title) => ({
  name: title.replaceAll(" ", ""),
  file: title.toLowerCase().replaceAll(" ", "-"),
  title,
  called: CALLED.includes(title),
}))

/** The component of a name as a contract writes it, or nothing when wave 1 has none of that name. */
export const componentNamed = (name: string): Component | undefined =>
  COMPONENTS.find((component) => component.name === name)
