// `look.css` of one component: every value of its parts, in the cascade layer `pickman`.
//
// A value depends on attributes of the outermost element, or of the part of an entry. Every rule of
// a part weighs the same, so of the rules that hold the last one counts, and the order of the rules
// is the order in which the entries of an axis win.

import { COMPONENTS } from "../../../contracts/names"
import { kindsOf } from "../../../contracts/options"
import type { AxisMap, Contract, Option } from "../../../contracts/types"
import { AXES, mapOf, type End } from "../../../contracts/value"
import { cssVariable } from "../../names"
import type { Token } from "../../tokens"
import { GENERATED_BY } from "../../types"
import { growsWithText } from "../grows"
import { fileOf, kebab } from "./ts"
import { isHere } from "./types"

/** What has to hold for a rule: selectors for the element, and queries for the window. */
type Conditions = { element: string[]; window: string[] }
/** One step of a value. A later one wins over an earlier one, and without an end nothing is set. */
type Step = { conditions: Conditions; end: End | undefined }

const ALWAYS: Conditions = { element: [], window: [] }

export const rootClass = (component: string) => `pm-${fileOf(component)}`
export const partClass = (component: string, part: string) => `${rootClass(component)}-${kebab(part)}`

/** A size: a token by its variable, which knows whether it is in rem, and a number in px. */
const size = (end: End | undefined) =>
  end === undefined || end === "none" ? "unset" : typeof end === "number" ? `${end}px` : reference(end)
/** Whatever has no unit. */
const plain = (end: End | undefined) =>
  end === undefined || end === "none" ? "unset" : typeof end === "number" ? `${end}` : reference(end)
const reference = (end: End) => `var(${cssVariable(String(end).slice(1, -1).split("."))})`

/** The properties of CSS that take a value of the contract as it is. */
const LENGTHS: Record<string, string[]> = {
  width: ["width"],
  height: ["min-height"],
  minWidth: ["min-width"],
  maxWidth: ["max-width"],
  maxHeight: ["max-height"],
  size: ["width", "height"],
  paddingX: ["padding-inline"],
  paddingY: ["padding-block"],
  paddingStart: ["padding-inline-start"],
  paddingEnd: ["padding-inline-end"],
  gap: ["gap"],
  radius: ["border-radius"],
  ringWidth: ["outline-width"],
  ringGap: ["outline-offset"],
}

/** A size that grows with the text of the user, in rem. A token of it has no variable in rem, so its number counts. */
const growing = (end: End | undefined, tokens: Map<string, Token>) => {
  if (end === undefined || end === "none") return "unset"
  const px = typeof end === "number" ? end : tokens.get(String(end).slice(1, -1))!.light
  return `${Number(px) / 16}rem`
}

/** The five properties of CSS that a step of the text stands for. */
function textSteps(end: End | undefined): string[] {
  const nothing = end === undefined || end === "none"
  const step = (name: string) => (nothing ? "unset" : reference(`${String(end).slice(0, -1)}.${name}}`))
  return [
    `font-family: ${step("family")}`,
    `font-size: ${step("size")}`,
    `line-height: ${step("line")}`,
    `font-weight: ${step("weight")}`,
    `letter-spacing: ${nothing ? "unset" : `calc(${step("tracking")} * 1em)`}`,
  ]
}

/** The width of a line, of the box of a part or else of a drawing in it. */
function lineWidth(
  end: End | undefined,
  own: (property: string) => string,
  hasLine: boolean,
  size: (end: End | undefined) => string,
): string[] {
  const nothing = end === undefined || end === "none"
  if (hasLine) return [`${own("lineWidth")}: ${nothing ? "1px" : size(end)}`]
  // Without a line of the box it is that of a drawing, in the colour of the text. The path of a
  // drawing stands half of it inside the edge, so it reads the variable.
  return [`${own("lineWidth")}: ${size(end)}`, `stroke-width: var(${own("lineWidth")})`]
}

/** What one end of a property says in CSS. `own` names a variable of the part, and `size` writes a length. */
function declare(
  property: string,
  end: End | undefined,
  own: (property: string) => string,
  hasLine: boolean,
  size: (end: End | undefined) => string,
): string[] {
  const nothing = end === undefined || end === "none"
  if (property in LENGTHS) return LENGTHS[property]!.map((name) => `${name}: ${size(end)}`)
  switch (property) {
    case "fill":
      return [`background-color: ${plain(end)}`]
    case "color":
    case "opacity":
      return [`${property}: ${plain(end)}`]
    // The line and the shadow share one property, so each fills a variable of it.
    case "line":
      return [`${own("line")}: ${nothing ? "transparent" : reference(end)}`]
    case "lineWidth":
      return lineWidth(end, own, hasLine, size)
    case "shadow":
      return [`${own("shadow")}: ${nothing ? "0 0 transparent" : reference(end)}`]
    case "ring":
      return nothing ? ["outline-style: none"] : ["outline-style: solid", `outline-color: ${reference(end)}`]
    // Code that moves the scale or places the part reads the variable.
    case "scale":
      return [`${own("scale")}: ${nothing ? "1" : plain(end)}`]
    case "offset":
      return [`${own("offset")}: ${nothing ? "0px" : size(end)}`]
    case "underline":
      return [`text-decoration-line: ${end === true ? "underline" : "none"}`]
    case "text":
      return textSteps(end)
    default:
      throw new Error(`the stylesheet of Svelte has no form for the property ${property}`)
  }
}

/** Reads the values of one contract as steps. */
function stepsIn(contract: Contract, tokens: Map<string, Token>) {
  const kinds = kindsOf(contract.options)
  const compact = tokens.get("breakpoint.compact")!.light

  /** What an axis can mean: the option of that name, and the fields of that name in the entries. */
  const meantBy = (axis: string) => {
    const own = Object.hasOwn(contract.options, axis) ? [contract.options[axis]!] : []
    return { own, fields: kinds.flatMap(({ own: fields }) => fields[axis] ?? []) }
  }

  /**
   * An element for which an attribute holds. The options are those of the outermost element. What an
   * entry can have as well, inside an entry only the entry says.
   */
  function holds(attribute: string, ofEntries: boolean): string {
    const root = `:scope${attribute}, :scope${attribute} *`
    return ofEntries && kinds.length > 0
      ? `:scope ${attribute}, :scope ${attribute} *, ${root}:not(:scope [data-entry], :scope [data-entry] *)`
      : root
  }

  /** The condition of one entry of an axis, or nothing for one that always holds. */
  function condition(axis: string, entry: string, option: Option | undefined): Conditions {
    const element = (selector: string): Conditions => ({ element: [selector], window: [] })
    if (axis === "window")
      return {
        element: [],
        window: [entry === "compact" ? `(width < ${compact}px)` : `(width >= ${compact}px)`],
      }
    if (axis === "state" || axis === "choice")
      return entry === "rest" ? ALWAYS : element(holds(`[data-${axis}-${entry}]`, true))
    const attribute = (value: string) => `[data-${kebab(axis)}="${value}"]`
    if (axis === "entry") return element(`:scope ${attribute(entry)}, :scope ${attribute(entry)} *`)
    const ofEntries = meantBy(axis).fields.length > 0
    // An option that nobody has written down is off or not set.
    const without = { boolean: "true", enum: undefined }[option!.type as string]
    if (option!.type !== "enum" && (entry === "false" || entry === "unset"))
      return element(`:not(${holds(attribute(without ?? "set"), ofEntries)})`)
    return element(holds(attribute(entry), ofEntries))
  }

  function covered(axis: string, entries: string[], option: Option | undefined): boolean {
    if (axis === "state" || axis === "choice") return entries.includes("rest")
    if (axis === "window") return entries.length === 2
    if (axis === "entry") return false
    if (option!.type !== "enum") return entries.length === 2
    const always = option!.required === true || option!.default !== undefined
    return always && option!.values!.every((value) => entries.includes(value))
  }

  function walk(value: End | AxisMap<End> | undefined, conditions: Conditions, steps: Step[]): Step[] {
    const map = value === undefined ? undefined : mapOf(value)
    if (!map) {
      steps.push({ conditions, end: value as End | undefined })
      return steps
    }
    const { axis, entries } = map
    const inner = (name: string) => entries.find(([entry]) => entry === name)?.[1]
    if (axis === "device") return walk(inner("pointer"), conditions, steps)

    const { own, fields } = meantBy(axis)
    const meant = [...own, ...fields]
    const option = meant.find(isHere)
    if (meant.length > 0 && !option) {
      // An option that the web does not have is never set there, and an enum then has no value.
      const missing = { boolean: "false", enum: "" }[meant[0]!.type as string] ?? "unset"
      return walk(inner(missing), conditions, steps)
    }

    const names = entries.map(([entry]) => entry)
    if (!covered(axis, names, option)) steps.push({ conditions, end: undefined })
    const order: readonly string[] = axis === "state" || axis === "choice" ? AXES[axis] : names
    for (const entry of order.filter((name) => names.includes(name))) {
      const more = condition(axis, entry, option)
      const both = {
        element: [...conditions.element, ...more.element],
        window: [...conditions.window, ...more.window],
      }
      walk(inner(entry), both, steps)
    }
    return steps
  }
  return (value: End | AxisMap<End>) => walk(value, ALWAYS, [])
}

const isAlways = ({ element, window }: Conditions) => element.length + window.length === 0

/** The rules of one element, for its properties with their steps. */
function rulesOf(
  selector: string,
  properties: { steps: Step[]; declare: (end: End | undefined) => string[] }[],
  whole: string[] = [],
): string[] {
  const rule = ({ element, window }: Conditions, declarations: string[]): string[] => {
    const which = element.length === 0 ? [":scope, :scope *"] : element
    const lines = [
      `${selector}${which.map((one) => `:where(${one})`).join("")} {`,
      ...declarations.map((one) => `  ${one};`),
      "}",
    ]
    return window.length === 0
      ? lines
      : [`@media ${window.join(" and ")} {`, ...lines.map((line) => `  ${line}`), "}"]
  }

  const base = properties.flatMap(({ steps, declare }) =>
    declare(steps.findLast(({ conditions }) => isAlways(conditions))?.end),
  )
  // Properties that change under the same conditions share their rules.
  const changing = properties
    .map(({ steps, declare }) => ({
      steps: steps.filter(({ conditions }) => !isAlways(conditions)),
      declare,
    }))
    .filter(({ steps }) => steps.length > 0)
  const alike = Map.groupBy(changing, ({ steps }) =>
    JSON.stringify(steps.map(({ conditions }) => conditions)),
  )
  return [
    ...(base.length + whole.length === 0 ? [] : rule(ALWAYS, [...whole, ...base])),
    ...[...alike.values()].flatMap((group) =>
      group[0]!.steps.flatMap(({ conditions }, index) =>
        rule(
          conditions,
          group.flatMap(({ steps, declare }) => declare(steps[index]!.end)),
        ),
      ),
    ),
  ]
}

export function stylesheetOf(contract: Contract, tokens: Map<string, Token>): string {
  const { name } = contract
  const steps = stepsIn(contract, tokens)
  const root = `.${rootClass(name)}`

  const parts = Object.entries(contract.parts).map(([part, { about: _about, on: _on, ...values }]) => {
    const own = (property: string) => `--${partClass(name, part)}-${kebab(property)}`
    const whole = ["box-sizing: border-box"]
    const shadows = [
      ...(values.line === undefined
        ? []
        : [
            `inset 0 0 0 ${values.lineWidth === undefined ? "1px" : `var(${own("lineWidth")})`} var(${own("line")})`,
          ]),
      ...(values.shadow === undefined ? [] : [`var(${own("shadow")})`]),
    ]
    if (shadows.length > 0) whole.push(`box-shadow: ${shadows.join(", ")}`)
    if (values.scale !== undefined) whole.push(`scale: var(${own("scale")})`)
    return rulesOf(
      `.${partClass(name, part)}`,
      Object.entries(values).map(([property, value]) => ({
        steps: steps(value),
        declare: (end) =>
          declare(property, end, own, values.line !== undefined, (end) =>
            growsWithText(contract, part, property) ? growing(end, tokens) : size(end),
          ),
      })),
      whole,
    )
  })
  const { press } = contract.access
  if (press !== undefined)
    parts.unshift(
      rulesOf(":scope", [
        { steps: steps(press), declare: (end) => [`--${rootClass(name)}-press-area: ${size(end)}`] },
      ]),
    )

  // Without the class of the component, its outermost part is its outermost element.
  const classes = Object.keys(contract.parts).map((part) => `.${partClass(name, part)}`)
  const outermost = `:is(${classes.join(", ")}):not(:is(${[root, ...classes].join(", ")}) *)`
  return [
    `/* ${GENERATED_BY} */`,
    "",
    "@layer pickman {",
    `  @scope (${classes.length === 0 ? root : `${root}, ${outermost}`}) to (${root}) {`,
    parts.map((rules) => rules.map((line) => `    ${line}`).join("\n")).join("\n\n"),
    "  }",
    "}",
    "",
  ].join("\n")
}

/** A part whose class another component has as well would take its look. */
export function checkClasses(contracts: Contract[]): void {
  const owners = new Map(COMPONENTS.map(({ name }) => [rootClass(name), name]))
  for (const { name, parts } of contracts)
    for (const part of Object.keys(parts)) {
      const own = partClass(name, part)
      const owner = owners.get(own)
      if (owner !== undefined)
        throw new Error(`the contract of ${name}: the part ${part} has the class ${own}, as ${owner} has`)
      owners.set(own, `${name}.${part}`)
    }
}
