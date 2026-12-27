// The section on the parts of a component: each part with its sizes and its colours.

import type { Contract, Part } from "../../contracts/types"
import { AXES, mapOf } from "../../contracts/value"
import { blocks, code, prose, table } from "./text"
import { cellOf, propertiesOf, type Property } from "./values"

/** The properties of a part as the head of a column or of a row names them. */
const PROPERTIES: Record<Property["name"], string> = {
  width: "Width",
  height: "Minimum height",
  minWidth: "Minimum width",
  maxWidth: "Maximum width",
  maxHeight: "Maximum height",
  size: "Width and height",
  paddingX: "Padding at the sides",
  paddingY: "Padding above and below",
  paddingStart: "Padding at the start",
  paddingEnd: "Padding at the end",
  gap: "Gap",
  offset: "Distance to its trigger or the edge of the window",
  radius: "Corner radius",
  fill: "Fill",
  line: "Line",
  lineWidth: "Line width",
  ring: "Ring",
  ringWidth: "Ring width",
  ringGap: "Gap to the ring",
  color: "Colour",
  text: "Text style",
  underline: "Underline",
  shadow: "Shadow",
  opacity: "Opacity",
  scale: "Scale",
}

/** The option, or the kind of entry, along which a value runs first. A state belongs into a cell. */
function optionOf(value: Property["value"]): string | undefined {
  const axis = mapOf(value)?.axis
  return axis === undefined || Object.hasOwn(AXES, axis) ? undefined : axis
}

/** The properties that no option chooses, one in each row. */
const plain = (properties: Property[]) =>
  table(
    ["Property", "Value"],
    properties.map(({ name, value }) => [PROPERTIES[name], cellOf(value)]),
  )

/** The properties that run along one option, one in each column. */
function along(axis: string, properties: Property[]): string {
  const columns = properties.map(({ name, value }) => ({
    head: PROPERTIES[name],
    // An underline that is not named is not there. Another property then keeps what it has.
    without: name === "underline" ? "no" : "not set",
    entries: new Map(mapOf(value)!.entries),
  }))
  const entries = new Set(columns.flatMap((column) => [...column.entries.keys()]))
  const named = (entry: string) => ({ set: "set", unset: "not set" })[entry] ?? code(entry)
  return table(
    [axis === "entry" ? "Entry" : code(axis), ...columns.map(({ head }) => head)],
    [...entries].map((entry) => [
      named(entry),
      ...columns.map((column) => {
        const value = column.entries.get(entry)
        return value === undefined ? column.without : cellOf(value)
      }),
    ]),
  )
}

function lookOf(part: Part): string {
  const tables = [...Map.groupBy(propertiesOf(part), ({ value }) => optionOf(value))].map(([axis, group]) =>
    axis === undefined ? plain(group) : along(axis, group),
  )
  return blocks(prose(part.about), ...tables) || "It has no look of its own."
}

export function partsOf({ parts }: Contract): string {
  const names = Object.keys(parts)
  if (names.length === 0) return "It has no parts of its own."
  return blocks(
    "A name with dots, such as `color.border`, is a token of the kit. " +
      "Any other length is in px: CSS pixels on the web, logical pixels in Flutter and points in egui.",
    ...names.flatMap((name) => [`### ${code(name)}`, lookOf(parts[name]!)]),
  )
}
