// The movements and the numbers of a contract as constants of Rust.

import type { Contract, Motion, TokenReference } from "../../../contracts/types"
import { rustField } from "../../names"
import { behind, doc, float, indent, onEgui, snake } from "./model"

/** The properties that keep their motion under reduced motion, unless the contract says otherwise. */
const COLOURS = ["fill", "line", "ring", "color", "opacity", "text", "underline", "shadow"]
/** The properties whose values have no unit. */
const PLAIN = [...COLOURS, "scale", "turn"]

const constant = (words: string) =>
  snake(words)
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .toUpperCase()

const token = (reference: string): string => `Motion::BASE.${rustField(reference.slice(1, -1).split("."))}`

/** A time in milliseconds. */
export const milliseconds = (ms: number): string =>
  Number.isInteger(ms) ? `Duration::from_millis(${ms})` : `Duration::from_micros(${Math.round(ms * 1000)})`

/** `multiple is false`, from the options that must hold. */
const condition = (motion: Motion) =>
  Object.entries(motion.if ?? {})
    .map(([option, value]) => `${option} is ${typeof value === "string" ? value : JSON.stringify(value)}`)
    .join(" and ")

/**
 * The names of the movements: `CONTROL_SCALE_MOTION` for `control.scale`. Where a contract has several
 * of one property, each also carries when it plays, and then what must hold.
 */
function namesOf(movements: Motion[]): Map<Motion, string> {
  const names = new Map<Motion, string>()
  const steps = [
    (motion: Motion) => constant(motion.what),
    (motion: Motion) => `_WHEN_${constant(motion.when)}`,
    (motion: Motion) => (motion.if ? `_IF_${constant(condition(motion))}` : ""),
  ]
  const name = (alike: Motion[], before: string, [step, ...rest]: typeof steps) => {
    if (!step) {
      alike.forEach((motion, index) => names.set(motion, `${before}_MOTION_${index + 1}`))
      return
    }
    for (const [words, group] of Map.groupBy(alike, (motion) => before + step(motion)))
      if (group.length === 1) names.set(group[0]!, `${words}_MOTION`)
      else name(group, words, rest)
  }
  name(movements, "", steps)
  return names
}

/** The movement whose progress another one takes: of those with that name, the one it plays with. */
function leaderOf(motion: Motion, movements: Motion[], contract: Contract): Motion {
  const alike = movements.filter((other) => other !== motion && other.what === motion.follows)
  const same = (other: Motion) => JSON.stringify(other.if) === JSON.stringify(motion.if)
  const leader =
    alike.find((other) => other.when === motion.when && same(other)) ??
    alike.find((other) => other.when === motion.when) ??
    alike.find(same) ??
    alike[0]
  if (!leader)
    throw new Error(
      `the contract of ${contract.name}: ${motion.what} follows ${motion.follows}, which egui does not have`,
    )
  return leader
}

function springOf(spring: NonNullable<Motion["spring"]>): string[] {
  const value = (part: "stiffness" | "damping" | "mass") =>
    typeof spring === "string" ? `${token(spring)}_${part}` : float(spring[part])
  return [
    "Transition::Spring(Spring {",
    ...(["stiffness", "damping", "mass"] as const).map((part) => `    ${part}: ${value(part)},`),
    "})",
  ]
}

const timedOf = (duration: TokenReference | number, curve: TokenReference | "linear"): string[] => [
  "Transition::Timed {",
  `    duration: ${typeof duration === "number" ? milliseconds(duration) : token(duration)},`,
  `    curve: ${curve === "linear" ? "Cubic::new(0.0, 0.0, 1.0, 1.0)" : token(curve)},`,
  "}",
]

const evenly = (count: number): number[] =>
  Array.from({ length: count }, (_, index) => Number((index / (count - 1)).toFixed(6)))

const maybe = (value: number | undefined) => (value === undefined ? "None" : `Some(${float(value)})`)
const list = (numbers: number[]) => `&[${numbers.map(float).join(", ")}]`

export function movementsOf(contract: Contract): string[][] {
  const movements = (contract.motion ?? []).filter(onEgui)
  const names = namesOf(movements)
  return movements.map((motion) => {
    const { spring, duration, curve, from, to, values = [], delay = 0, loop, reduced } = motion
    const property = motion.what.split(".")[1]!
    const unit = motion.unit ?? (PLAIN.includes(property) ? "none" : "px")
    const under = reduced ?? (COLOURS.includes(property) ? "keep" : "jump")
    const own = spring ? springOf(spring) : curve ? timedOf(duration!, curve) : undefined
    const timing = own
      ? [`Timing::Own(${own[0]}`, ...own.slice(1, -1), `${own.at(-1)})`]
      : [`Timing::Follows(&${names.get(leaderOf(motion, movements, contract))})`]
    return [
      ...doc(
        `\`${motion.what}\`, when: ${motion.when}.${motion.if ? ` Only while ${condition(motion)}.` : ""}`,
      ),
      `pub const ${names.get(motion)}: Movement = Movement {`,
      `    unit: MovementUnit::${{ none: "None", px: "Px", share: "Share" }[unit]},`,
      `    from: ${maybe(from)},`,
      `    to: ${maybe(to)},`,
      `    values: ${list(values)},`,
      `    at: ${list(motion.at ?? (values.length > 0 ? evenly(values.length) : []))},`,
      ...indent(behind("timing: ", timing, ",")),
      `    delay: ${delay === 0 ? "Duration::ZERO" : milliseconds(delay)},`,
      `    repeats: ${loop === true},`,
      `    reduced: Reduced::${{ jump: "Jump", keep: "Keep", pulse: "Pulse" }[under]},`,
      "};",
    ]
  })
}

export const numbersOf = (contract: Contract): string[][] =>
  Object.entries(contract.numbers ?? {})
    .filter(([, number]) => onEgui(number))
    .map(([name, { value, unit, about }]) => [
      ...doc(about + (unit === "px/s" ? " In points per second." : "")),
      unit === "ms"
        ? `pub const ${constant(name)}: Duration = ${milliseconds(value)};`
        : `pub const ${constant(name)}: f32 = ${float(value)};`,
    ])
