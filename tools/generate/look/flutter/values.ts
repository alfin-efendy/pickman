// The values of a part as methods in Dart. A method asks for what its value depends on: an option, a
// field of an entry, the states and the choices that hold. Flutter is always `touch`, and always
// `compact`.

import { kindsOf } from "../../../contracts/options"
import {
  COLOR_PROPERTIES,
  type AxisMap,
  type Contract,
  type Option,
  type Part,
  type Value,
} from "../../../contracts/types"
import { AXES, mapOf, type End } from "../../../contracts/value"
import { dartField } from "../../names"
import { capital, constantOf, double, tokenName } from "./dart"
import { isHere, type Types } from "./types"

/** What Flutter takes on the axes that no component asks about. */
const FIXED: Record<string, string> = { device: "touch", window: "compact" }

/** A parameter of a method, with what it is called for each entry of its axis. */
type Parameter = {
  name: string
  declaration: string
  /** The patterns of its entries, in the order in which they are tried. */
  patterns: { entry: string; pattern: string }[]
  /** Whether nothing is left once a value has named these entries. */
  covered: (named: Map<string, Node>) => boolean
}

/** A value with everything taken out that is the same in every Flutter application. */
type Node = { end: End } | { axis: string; entries: Map<string, Node> } | undefined

/** The kinds of entries, of which a value along `entry` names one. */
export const kindEnum = (contract: Contract) => `${contract.name}Kind`
const kindNames = (contract: Contract) => [...new Set(kindsOf(contract.options).map(({ name }) => name))]

export function kindDeclaration(contract: Contract): string {
  return [
    `/// The kinds of entries in ${contract.name}, for the values that depend on them.`,
    `enum ${kindEnum(contract)} {`,
    ...kindNames(contract).map((kind) => `  ${kind},`),
    "}",
  ].join("\n")
}

const entriesOf = (option: Option) =>
  option.type === "boolean" ? ["true", "false"] : option.type === "enum" ? option.values! : ["set", "unset"]

export function valuesOf(types: Types) {
  const { contract } = types

  /** What an axis can mean: the option of that name, and the fields of that name in the entries. */
  const meantBy = (axis: string): Option[] => {
    const own = Object.hasOwn(contract.options, axis) ? [contract.options[axis]!] : []
    return [...own, ...kindsOf(contract.options).flatMap(({ own: fields }) => fields[axis] ?? [])]
  }

  function reduce(value: End | AxisMap<End> | undefined): Node {
    if (value === undefined) return undefined
    const map = mapOf(value)
    if (!map) return { end: value as End }
    const meant = meantBy(map.axis)
    // An option that Flutter does not have is never set there, and an enum then has no value.
    const missing = meant.length > 0 && !meant.some(isHere) ? meant[0]! : undefined
    const fixed =
      FIXED[map.axis] ??
      (missing && { boolean: "false", enum: "none of them" }[missing.type as string]) ??
      (missing && "unset")
    if (fixed !== undefined) return reduce(map.entries.find(([entry]) => entry === fixed)?.[1])
    return { axis: map.axis, entries: new Map(map.entries.map(([entry, inner]) => [entry, reduce(inner)])) }
  }

  /** Every axis of a value, with the entries that its maps name. */
  function axesIn(node: Node, found = new Map<string, Set<string>>()): Map<string, Set<string>> {
    if (!node || "end" in node) return found
    const entries = found.get(node.axis) ?? new Set()
    found.set(node.axis, entries)
    node.entries.forEach((inner, entry) => {
      entries.add(entry)
      axesIn(inner, found)
    })
    return found
  }

  function parameterOf(axis: string, entries: Set<string>): Parameter {
    if (axis === "state" || axis === "choice") {
      const [name, type] = axis === "state" ? ["states", "LookState"] : ["choices", "LookChoice"]
      // The last one in the order of the axis wins, so it is tried first.
      const named = AXES[axis].filter((entry) => entry !== "rest" && entries.has(entry)).reverse()
      return {
        name: name!,
        declaration: `required Set<${type}> ${name}`,
        patterns: [
          ...named.map((entry) => ({ entry, pattern: `_ when ${name}.contains(${type}.${entry})` })),
          { entry: "rest", pattern: "_" },
        ],
        covered: (named) => named.has("rest"),
      }
    }
    const all = (named: Map<string, Node>, entries: readonly string[]) =>
      entries.every((entry) => named.has(entry))
    if (axis === "entry") {
      const type = kindEnum(contract)
      const kinds = kindNames(contract)
      return {
        name: "entry",
        declaration: `required ${type} entry`,
        patterns: kinds.map((entry) => ({ entry, pattern: `${type}.${entry}` })),
        covered: (named) => all(named, kinds),
      }
    }

    // An option and the fields of several kinds can share a name: it is the one with these entries.
    const option = meantBy(axis)
      .filter(isHere)
      .find((one) => [...entries].every((entry) => entriesOf(one).includes(entry)))
    if (!option)
      throw new Error(
        `the contract of ${contract.name}: no one option ${axis} has ${[...entries].join(", ")}`,
      )
    const isOwn = option === contract.options[axis]
    if (option.type === "enum") {
      const type = types.named.get(option)!
      const always = option.required === true || option.default !== undefined
      return {
        name: axis,
        declaration: `${isOwn ? "required " : ""}${type}${isOwn && always ? "" : "?"} ${axis}`,
        patterns: option.values!.map((entry) => ({ entry, pattern: `${type}.${entry}` })),
        covered: (named) => isOwn && always && all(named, option.values!),
      }
    }
    const [yes, no] = entriesOf(option)
    const name = option.type === "boolean" ? axis : `has${capital(axis)}`
    return {
      name,
      declaration: isOwn ? `required bool ${name}` : `bool ${name} = false`,
      patterns: [
        { entry: yes!, pattern: "true" },
        { entry: no!, pattern: "false" },
      ],
      covered: (named) => all(named, [yes!, no!]),
    }
  }

  /** The text styles that the file needs, each in a getter of its own. */
  const styles = new Set<string>()

  function endOf(property: string, end: End, grows: boolean): string {
    if (end === "none") return "null"
    if (typeof end === "boolean") return String(end)
    if (grows) return `${typeof end === "number" ? double(end) : constantOf(end)} * iconScale`
    if (typeof end === "number") return double(end)
    const name = tokenName(end)
    if (property === "text") {
      const style = dartField(name.split("."))
      styles.add(style)
      return `_${style}Text`
    }
    return name.startsWith("color.") ? `colors.${dartField(name.split("."))}` : constantOf(end)
  }

  const typeOfProperty = (property: string) =>
    (COLOR_PROPERTIES as readonly string[]).includes(property)
      ? "Color"
      : property === "text"
        ? "LookText"
        : property === "shadow"
          ? "PmBoxShadow"
          : property === "underline"
            ? "bool"
            : "double"

  /** A method for a value. One that `grows` is the size at a text size of 100%. */
  function method(name: string, property: string, value: Value | Part["underline"], grows = false): string {
    const node = reduce(value as End)
    const unset = property === "underline" ? "false" : "null"
    const parameters = new Map(
      [...axesIn(node)].map(([axis, entries]) => [axis, parameterOf(axis, entries)] as const),
    )
    const render = (node: Node, indent: string): string => {
      if (!node) return unset
      if ("end" in node) return endOf(property, node.end, grows && node.end !== 0)
      const { name, patterns, covered } = parameters.get(node.axis)!
      const arms = patterns.filter(({ entry }) => node.entries.has(entry))
      return [
        `switch (${name}) {`,
        ...arms.map(
          ({ entry, pattern }) =>
            `${indent}  ${pattern} => ${render(node.entries.get(entry), `${indent}  `)},`,
        ),
        ...(covered(node.entries) ? [] : [`${indent}  _ => ${unset},`]),
        `${indent}}`,
      ].join("\n")
    }
    const body = render(node, "  ")
    const open = /\bnull\b/.test(body) ? "?" : ""
    const asked = [...parameters.values()].map(({ declaration }) => declaration).join(", ")
    return `  ${typeOfProperty(property)}${open} ${name}(${asked && `{${asked}}`}) => ${body};`
  }

  return {
    method,
    /** The getters of the styles that the methods so far have named. */
    styles: () =>
      [...styles].map((style) =>
        [
          `  LookText get _${style}Text => LookText(`,
          ...["family", "size", "line", "weight", "tracking"].map(
            (step) => `    ${step}: text.${style}${capital(step)},`,
          ),
          "  );",
        ].join("\n"),
      ),
  }
}
