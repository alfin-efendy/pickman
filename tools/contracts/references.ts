// Whatever a contract names has to exist: a token, an axis with its entry, a part, a fixture, an
// option, an event, and another component. The schema sees only how a name is written.

import type { Token } from "../generate/tokens"
import { componentNamed, COMPONENTS } from "./names"
import {
  axesOf,
  checkHeld,
  checkOptions,
  entriesFor,
  eventsOf,
  fieldsOf,
  kindsOf,
  listed,
  type Kind,
  type Report,
} from "./options"
import { shown, type Path } from "./schema"
import {
  COLOR_PROPERTIES,
  LENGTH_PROPERTIES,
  platformsOf,
  SHARE_PROPERTIES,
  type AxisMap,
  type Contract,
  type Fixture,
  type Options,
  type Platform,
  type Step,
  type Value,
} from "./types"
import { AXES, mapOf, type End } from "./value"

/** The parts of another component by its name, or nothing while its contract is not there. */
export type PartsOf = (component: string) => string[] | undefined

const KINDS: Record<Token["type"], string> = {
  color: "a colour",
  dimension: "a length",
  number: "a number",
  duration: "a duration",
  cubicBezier: "a curve",
  shadow: "a shadow",
  fontFamily: "a font",
  fontWeight: "a font weight",
}

/** What a token is, by its name. A text style and a spring are groups of tokens with one name. */
function kindOfToken(name: string, tokens: Map<string, Token>): string | undefined {
  const token = tokens.get(name)
  if (token) return KINDS[token.type]
  if (tokens.has(`${name}.stiffness`)) return "a spring"
  if (tokens.has(`${name}.size`) && tokens.has(`${name}.line`)) return "a text style"
  return undefined
}

/** What each property of a part takes. */
const TAKES: Record<string, string> = {
  ...Object.fromEntries(COLOR_PROPERTIES.map((name) => [name, "a colour"])),
  ...Object.fromEntries(LENGTH_PROPERTIES.map((name) => [name, "a length"])),
  ...Object.fromEntries(SHARE_PROPERTIES.map((name) => [name, "a number"])),
  text: "a text style",
  shadow: "a shadow",
}

export function checkReferences(
  contract: Contract,
  tokens: Map<string, Token>,
  partsOf: PartsOf,
  report: Report,
): void {
  const parts = Object.keys(contract.parts)
  const kinds = kindsOf(contract.options)

  const token = (end: unknown, takes: string, path: Path) => {
    if (end === "none" || end === "linear" || typeof end === "object") return
    if (typeof end === "number") {
      if (!["a length", "a number", "a duration"].includes(takes))
        report(path, `expected ${takes}, found the number ${end}`)
      return
    }
    const name = String(end).slice(1, -1)
    const kind = kindOfToken(name, tokens)
    if (!kind) report(path, `there is no token ${name}`)
    else if (kind !== takes) report(path, `expected ${takes}, and the token ${name} is ${kind}`)
  }

  /** The kinds that count below an entry of a map: the one it names, or those whose field can be that. */
  const kindsBelow = (axis: string, entry: string, within: Kind[]): Kind[] =>
    axis === "entry"
      ? within.filter((kind) => kind.name === entry)
      : Object.hasOwn(AXES, axis)
        ? within
        : within.filter((kind) => entriesFor(axis, contract, kinds, kind).includes(entry))

  /** Every map of a value, down to its ends. */
  const value = <E extends End>(
    given: E | AxisMap<E>,
    path: Path,
    end: (end: E, path: Path) => void,
    builtIn = true,
    within: Kind[] = kinds,
  ): void => {
    const map = mapOf(given)
    if (!map) return end(given as E, path)
    const axes = axesOf(contract, within, builtIn)
    const entries = axes.get(map.axis)
    if (!entries)
      return report(
        [...path, map.axis],
        `there is no axis ${map.axis} here; there are ${listed(axes.keys())}`,
      )
    for (const [entry, inner] of map.entries) {
      const here = [...path, map.axis, entry]
      if (!entries.includes(entry))
        report(here, `the axis ${map.axis} has no entry ${entry}; its entries are ${listed(entries)}`)
      const below = entries.includes(entry) ? kindsBelow(map.axis, entry, within) : within
      value(inner, here, end, builtIn, below)
    }
  }

  const ownPart = (name: string, path: Path): boolean => {
    if (parts.includes(name)) return true
    report(path, `there is no part ${name}; the parts are ${listed(parts)}`)
    return false
  }

  const options = (given: Options, path: Path, inside: boolean) => {
    for (const [name, option] of Object.entries(given)) {
      const here = [...path, name]
      if (option.type === "event" && !inside)
        report(here, "an event stands inside an entry or a group; one of the component stands in events")
      if (
        option.type === "enum" &&
        option.default !== undefined &&
        !option.values?.includes(String(option.default))
      )
        report(
          [...here, "default"],
          `there is no value ${option.default}; the values are ${listed(option.values ?? [])}`,
        )
      if (typeof option.entries === "string") {
        if (typeof contract.options[option.entries]?.entries !== "object")
          report([...here, "entries"], `there is no list ${option.entries} among the options`)
      } else {
        for (const [kind, fields] of Object.entries(option.entries ?? {}))
          options(fields, [...here, "entries", kind], true)
      }
      if (option.fields) options(option.fields, [...here, "fields"], true)
    }
  }
  options(contract.options, ["options"], false)

  for (const name of Object.keys(contract.insteadOf ?? {}))
    if (!componentNamed(name)) report(["insteadOf", name], unknownComponent(name))

  for (const [name, part] of Object.entries(contract.parts)) {
    const { about: _about, on, underline, ...values } = part
    if (on !== undefined && on !== "page") ownPart(on, ["parts", name, "on"])
    if (underline !== undefined) value(underline, ["parts", name, "underline"], () => {})
    for (const [property, given] of Object.entries(values) as [string, Value][])
      value(given, ["parts", name, property], (end, path) => token(end, TAKES[property]!, path))
  }

  /** The options and every field, because a name can mean either in a movement and in access. */
  const holders = [...Object.entries(contract.options), ...fieldsOf(contract.options)]
  const meant = (name: string) => holders.filter(([other]) => other === name)
  const movements = contract.motion ?? []
  movements.forEach((motion, index) => {
    const path: Path = ["motion", index]
    const [part, property, ...more] = motion.what.split(".")
    if (!part || !property || more.length > 0)
      report(
        [...path, "what"],
        `expected a part and its property, such as control.scale, found ${shown(motion.what)}`,
      )
    else ownPart(part, [...path, "what"])
    if (
      motion.follows !== undefined &&
      !movements.some((other) => other !== motion && other.what === motion.follows)
    )
      report([...path, "follows"], `there is no movement ${motion.follows} to follow`)
    const platforms = motion.only ?? platformsOf(contract)
    for (const [name, held] of Object.entries(motion.if ?? {})) {
      const here = [...path, "if", name]
      if (meant(name).length === 0)
        report(here, `there is no option ${name}; there are ${listed(Object.keys(contract.options))}`)
      else checkHeld(held, meant(name), here, { contract, platforms, report })
    }
    if (motion.spring !== undefined) token(motion.spring, "a spring", [...path, "spring"])
    if (motion.duration !== undefined) token(motion.duration, "a duration", [...path, "duration"])
    if (motion.curve !== undefined) token(motion.curve, "a curve", [...path, "curve"])
  })

  const { access } = contract
  value(access.role, ["access", "role"], () => {}, false)
  if (access.press !== undefined)
    value(access.press, ["access", "press"], (end, path) => token(end, "a length", path))
  const names = [access.name ?? []].flat()
  names.forEach((name, index) => {
    if (!Object.hasOwn(contract.options, name))
      report(
        ["access", "name", ...(Array.isArray(access.name) ? [index] : [])],
        `there is no option ${name}; there are ${listed(Object.keys(contract.options))}`,
      )
  })
  for (const [name, part] of Object.entries(access.parts ?? {})) {
    const path: Path = ["access", "parts", name]
    ownPart(name, path)
    value(part.role, [...path, "role"], () => {}, false)
    if (part.name !== undefined && meant(part.name).length === 0)
      report([...path, "name"], `there is no option and no field ${part.name}`)
  }

  for (const [name, fixture] of Object.entries(contract.fixtures ?? {}))
    for (const [use, component] of Object.entries(fixture.uses))
      if (!componentNamed(component)) report(["fixtures", name, "uses", use], unknownComponent(component))

  contract.cases.forEach((one, index) => {
    const path: Path = ["cases", index]
    const platforms = one.only ?? platformsOf(contract)
    const scene = checkScene(one, contract, partsOf, path, platforms, report)
    const { expect } = one
    if (expect.options)
      checkOptions(expect.options, contract, [...path, "expect", "options"], platforms, report)
    const partAt = (name: string, ...way: Path) => scene(name, [...path, "expect", ...way])
    if (typeof expect.focus === "string") partAt(expect.focus, "focus")
    for (const key of ["visible", "accessOf", "size"] as const)
      for (const name of Object.keys(expect[key] ?? {})) partAt(name, key, name)
    expect.place?.forEach(([part, , other], place) => {
      partAt(part, "place", place, 0)
      partAt(other, "place", place, 2)
    })
    const { own, carried } = eventsOf(contract)
    expect.events?.forEach(([event, ...values], place) => {
      const at: Path = [...path, "expect", "events", place]
      // row/copy-path.onPress: the part that carries the event, then its name.
      const [, part, name] = /^(?:(.+)\.)?([^.]+)$/.exec(String(event)) ?? [
        undefined,
        undefined,
        String(event),
      ]
      if (part !== undefined && !ownPart(part.split("/")[0]!, at)) return
      const known = part === undefined ? [...own, ...carried] : carried
      if (!known.includes(name!))
        return report(at, `there is no event ${name}${part ? ` of ${part}` : ""}; there are ${listed(known)}`)
      // It carries the new value of its option. What another event carries, the contract does not say.
      const changing = holders.filter(([, option]) => option.event === name)
      if (values.length > 0 && !Object.hasOwn(contract.events ?? {}, name!))
        checkHeld(values[0], changing, [...at, 1], { contract, platforms, report })
    })
  })
}

const unknownComponent = (name: string) =>
  `there is no component ${name}; the components are ${listed(COMPONENTS.map((component) => component.name))}`

/** What a case and an example have in common: options, a fixture and steps. */
export type Scene = { with?: { [option: string]: unknown }; fixture?: string; do?: Step[] }

/**
 * The options, the fixture and the steps of a case or an example. It gives back what checks the
 * name of a part there, for whatever else names one.
 */
export function checkScene(
  scene: Scene,
  contract: Contract,
  partsOf: PartsOf,
  path: Path,
  platforms: readonly Platform[],
  report: Report,
): (name: string, path: Path) => void {
  const fixtures = contract.fixtures ?? {}
  const parts = Object.keys(contract.parts)
  let fixture: Fixture | undefined
  if (scene.fixture !== undefined) {
    if (Object.hasOwn(fixtures, scene.fixture)) fixture = fixtures[scene.fixture]
    else
      report(
        [...path, "fixture"],
        `there is no fixture ${scene.fixture}; the fixtures are ${listed(Object.keys(fixtures))}`,
      )
  }

  /** `control`, `row/large`, or `field.control` for a part of another component in the fixture. */
  const part = (name: string, at: Path) => {
    const [, use, base] = /^(?:([^./]+)\.)?([^./]+)/.exec(name)!
    if (use === undefined) {
      if (!parts.includes(base!)) report(at, `there is no part ${base}; the parts are ${listed(parts)}`)
      return
    }
    if (!fixture) {
      // A fixture that does not exist is refused already.
      if (scene.fixture === undefined) report(at, `without a fixture there is no component ${use}`)
      return
    }
    const component = Object.hasOwn(fixture.uses, use) ? fixture.uses[use]! : undefined
    if (component === undefined) {
      const uses = listed(Object.keys(fixture.uses))
      return report(at, `the fixture ${scene.fixture} has no component ${use}; it has ${uses}`)
    }
    const theirs = partsOf(component)
    if (!theirs) report(at, `the contract of ${component} is not there, so nothing can name a part of it yet`)
    else if (!theirs.includes(base!))
      report(at, `${component} has no part ${base}; its parts are ${listed(theirs)}`)
  }

  if (scene.with) checkOptions(scene.with, contract, [...path, "with"], platforms, report)
  scene.do?.forEach((step, index) => {
    const here: Path = [...path, "do", index]
    for (const key of ["focus", "press", "hover"] as const)
      if (step[key] !== undefined) part(step[key], [...here, key])
    if (step.hold) part(step.hold.part, [...here, "hold", "part"])
    if (step.set) checkOptions(step.set, contract, [...here, "set"], platforms, report)
  })
  return part
}
