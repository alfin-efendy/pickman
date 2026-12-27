// A value of a contract as a function of Rust. Its maps become `match` and `if`, and the options,
// states and entries that they run along become its parameters.

import type { AxisMap, Flag, Value } from "../../../contracts/types"
import { AXES, mapOf, type End } from "../../../contracts/value"
import { rustField, rustType as groupType } from "../../names"
import {
  always,
  behind,
  everyField,
  float,
  indent,
  kindsIn,
  pascal,
  snake,
  type EnumType,
  type Model,
} from "./model"

/** Turns what stands at an end into an expression, over one or several lines. */
type Leaf = (end: End) => string[]

/** Where the value of an axis comes from. */
type Axis =
  | { is: "device" | "window" | "entry" }
  | { is: "held"; order: readonly string[] }
  | { is: "enum"; of: EnumType; rust: string; always: boolean }
  | { is: "yes"; rust: string }
  | { is: "set"; rust: string }
  /** An option that this platform does not have. */
  | { is: "missing"; entry?: string }

const same = (keys: string[], words: string[]) => keys.every((key) => words.includes(key))

function axisOf(model: Model, name: string, keys: string[]): Axis {
  if (name === "device" || name === "window" || name === "entry") return { is: name }
  if (name === "state" || name === "choice") return { is: "held", order: AXES[name] }
  const fields = everyField(model).filter((field) => field.name === name)
  if (same(keys, ["true", "false"]))
    return fields.length > 0 ? { is: "yes", rust: snake(name) } : { is: "missing", entry: "false" }
  if (same(keys, ["set", "unset"]))
    return fields.length > 0 ? { is: "set", rust: `has_${snake(name)}` } : { is: "missing", entry: "unset" }
  for (const field of fields)
    if (field.type.is === "enum" && same(keys, field.type.of.values))
      return { is: "enum", of: field.type.of, rust: field.rust, always: always(field) }
  return { is: "missing" }
}

type Branching = { axis: Axis; name: string; at: { [entry: string]: End | AxisMap<End> } }

/** A map of a value, after the maps whose way is already known here have been taken. */
function reduce(model: Model, value: End | AxisMap<End> | undefined): End | Branching | undefined {
  if (value === undefined) return undefined
  const map = mapOf(value)
  if (!map) return value as End
  const at = Object.fromEntries(map.entries)
  const axis = axisOf(model, map.axis, Object.keys(at))
  if (axis.is === "device") return reduce(model, at["pointer"])
  if (axis.is === "missing") return axis.entry === undefined ? undefined : reduce(model, at[axis.entry])
  return { axis, name: map.axis, at }
}

const isMap = (value: End | Branching | undefined): value is Branching => typeof value === "object"

/** The entries that an axis can have. A state that no map names counts as `rest`. */
function entriesOf(model: Model, { axis, at }: Branching): string[] {
  switch (axis.is) {
    case "held":
      return ["rest", ...axis.order.filter((entry) => entry !== "rest" && entry in at)]
    case "enum":
      return axis.of.values
    case "yes":
      return ["true", "false"]
    case "set":
      return ["set", "unset"]
    case "window":
      return ["compact", "wide"]
    case "entry":
      return kindsIn(model)
    default:
      return []
  }
}

/** Whether every way through a value ends with something. */
function isTotal(model: Model, value: End | AxisMap<End> | undefined): boolean {
  const map = reduce(model, value)
  if (!isMap(map)) return map !== undefined && map !== "none"
  if (map.axis.is === "enum" && !map.axis.always) return false
  return entriesOf(model, map).every((entry) => isTotal(model, map.at[entry]))
}

type Written = {
  /** What stands where nothing is given. */
  without: string
  leaf: Leaf
}

function expression(model: Model, value: End | AxisMap<End> | undefined, how: Written): string[] {
  const map = reduce(model, value)
  if (map === undefined || map === "none") return [how.without]
  if (!isMap(map)) return how.leaf(map)
  const { axis, at } = map
  const inner = (entry: string) => expression(model, at[entry], how)

  const choose = (ways: [condition: string, entry: string][], last: string): string[] => {
    if (ways.length === 0) return inner(last)
    const lines: string[] = []
    ways.forEach(([condition, entry], index) => {
      lines.push(`${index === 0 ? "" : "} else "}if ${condition} {`, ...indent(inner(entry)))
    })
    return [...lines, "} else {", ...indent(inner(last)), "}"]
  }
  const match = (of: string, entries: string[], pattern: (entry: string) => string, whole: boolean) => {
    const given = entries.filter((entry) => entry in at)
    const arms = given.flatMap((entry) => {
      const lines = inner(entry)
      return lines[0]!.startsWith("if ")
        ? [`${pattern(entry)} => {`, ...indent(lines), "}"]
        : behind(`${pattern(entry)} => `, lines, ",")
    })
    if (!whole || given.length < entries.length) arms.push(`_ => ${how.without},`)
    return [`match ${of} {`, ...indent(arms), "}"]
  }

  switch (axis.is) {
    case "yes":
      return choose([[axis.rust, "true"]], "false")
    case "set":
      return choose([[axis.rust, "set"]], "unset")
    case "window":
      return choose([["window_width < Breakpoint::BASE.compact", "compact"]], "wide")
    case "held": {
      // The last one in the order of components.md counts, so it is asked for first.
      const named = axis.order.filter((entry) => entry !== "rest" && entry in at).reverse()
      return choose(
        named.map((entry) => [`${map.name}.${entry}`, entry]),
        "rest",
      )
    }
    case "enum": {
      const pattern = (entry: string) => `${axis.of.name}::${pascal(entry)}`
      return axis.always
        ? match(axis.rust, axis.of.values, pattern, true)
        : match(axis.rust, axis.of.values, (entry) => `Some(${pattern(entry)})`, false)
    }
    case "entry":
      return match("entry", kindsIn(model), (entry) => `${model.name}EntryKind::${pascal(entry)}`, true)
    default:
      return [how.without]
  }
}

/** The axes that a value really runs along here, by their names. */
function axesIn(model: Model, value: End | AxisMap<End> | undefined, found: Map<string, Axis>) {
  const map = reduce(model, value)
  if (!isMap(map)) return found
  if (map.axis.is === "held" && Object.keys(map.at).every((entry) => entry === "rest")) {
    return axesIn(model, map.at["rest"], found)
  }
  found.set(map.name, map.axis)
  for (const inner of Object.values(map.at)) axesIn(model, inner, found)
  return found
}

function parametersOf(model: Model, axes: Map<string, Axis>): string[] {
  const own = model.fields.map((field) => field.name)
  const last = ["choice", "state", "window"]
  const place = (name: string) =>
    own.includes(name) ? own.indexOf(name) : own.length + (name === "entry" ? 0 : 2 + last.indexOf(name))
  return [...axes]
    .sort(([a], [b]) => place(a) - place(b))
    .map(([name, axis]) => {
      switch (axis.is) {
        case "held":
          return name === "state" ? "state: States" : "choice: Choices"
        case "window":
          return "window_width: f32"
        case "entry":
          return `entry: ${model.name}EntryKind`
        case "enum":
          return `${axis.rust}: ${axis.always ? axis.of.name : `Option<${axis.of.name}>`}`
        case "yes":
        case "set":
          return `${axis.rust}: bool`
        default:
          throw new Error(`${model.name}: ${name} is no parameter`)
      }
    })
}

const pathOf = (token: End): string[] | undefined =>
  typeof token === "string" ? /^\{(.+)\}$/.exec(token)?.[1]?.split(".") : undefined

const TEXT_FIELDS = ["family", "size", "line", "weight", "tracking"]

/** What stands at an end, by the kind of the property. */
function leafOf(property: "color" | "text" | "shadow" | "number"): (end: End) => string[] {
  return (end) => {
    if (typeof end === "number") return [float(end)]
    const path = pathOf(end)
    if (!path) throw new Error(`${String(end)} is no value`)
    const field = rustField(path)
    if (property === "color") return [`colors.${field}`]
    if (property === "text")
      return ["TextLook {", ...TEXT_FIELDS.map((one) => `    ${one}: texts.${field}_${one},`), "}"]
    return [`${groupType(path[0]!)}::BASE.${field}`]
  }
}

const RETURNS = { color: "Color", text: "TextLook", shadow: "BoxShadow", number: "f32" }

/** One function for one property. `kind` says what it gives. */
export function functionFor(
  model: Model,
  name: string,
  value: Value,
  kind: "color" | "text" | "shadow" | "number",
): string[] {
  const total = isTotal(model, value)
  const plain = leafOf(kind)
  const leaf: Leaf = total ? plain : (end) => behind("Some(", plain(end), ")")
  const body = expression(model, value, { without: "None", leaf })
  const given = [kind === "color" && "colors: &Colors", kind === "text" && "texts: &Text"].filter(
    (one) => typeof one === "string",
  )
  // A value that is nothing on every way reads no colour and no text style.
  const used = given.filter((one) => body.some((line) => line.includes(`${one.split(":")[0]}.`)))
  const parameters = [...used, ...parametersOf(model, axesIn(model, value, new Map()))]
  const gives = total ? RETURNS[kind] : `Option<${RETURNS[kind]}>`
  return [`pub fn ${name}(${parameters.join(", ")}) -> ${gives} {`, ...indent(body), "}"]
}

/** One function for a property that is yes or no. What is not set is no. */
export function flagFor(model: Model, name: string, value: Flag): string[] {
  const body = expression(model, value, { without: "false", leaf: (end) => [String(end)] })
  const parameters = parametersOf(model, axesIn(model, value, new Map()))
  return [`pub fn ${name}(${parameters.join(", ")}) -> bool {`, ...indent(body), "}"]
}
