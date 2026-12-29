// The movements and the numbers of a contract as constants of its look.

import type { Contract, ContractNumber, Motion, TokenReference } from "../../../contracts/types"
import { camel, capital, constantOf, doc, double, milliseconds } from "./dart"
import { isHere } from "./types"

/** The properties that keep their motion under reduced motion, unless the contract says otherwise. */
const LOOKS = ["fill", "line", "ring", "color", "opacity", "text", "underline", "shadow"]
/** The properties whose values have no unit. */
const PLAIN = [...LOOKS, "scale", "turn"]

export type Member = { name: string; lines: string[] }

const property = ({ what }: Motion) => what.split(".")[1]!

/** `Only while multiple is false`, from the options that must hold. */
const condition = (motion: Motion) =>
  Object.entries(motion.if ?? {})
    .map(([option, value]) => `${option} is ${typeof value === "string" ? value : JSON.stringify(value)}`)
    .join(" and ")

/**
 * The names of the movements: `controlScaleMotion` for `control.scale`. Where a contract has several
 * of one property, each also carries when it plays, and then what must hold.
 */
function namesOf(movements: Motion[]): Map<Motion, string> {
  const names = new Map<Motion, string>()
  const steps = [
    (motion: Motion) => camel(motion.what),
    (motion: Motion) => capital(camel(`when ${motion.when}`)),
    (motion: Motion) => (motion.if ? capital(camel(`if ${condition(motion)}`)) : ""),
  ]
  const name = (alike: Motion[], before: string, [step, ...rest]: typeof steps) => {
    if (!step) {
      alike.forEach((motion, index) => names.set(motion, `${before}Motion${index + 1}`))
      return
    }
    const groups = Map.groupBy(alike, (motion) => before + step(motion))
    for (const [words, group] of groups)
      if (group.length === 1) names.set(group[0]!, `${words}Motion`)
      else name(group, words, rest)
  }
  name(movements, "", steps)
  return names
}

const springOf = (spring: NonNullable<Motion["spring"]>): string => {
  const parts = ["stiffness", "damping", "mass"] as const
  const value = (part: (typeof parts)[number]) =>
    typeof spring === "string" ? constantOf(`${spring.slice(0, -1)}.${part}}`) : double(spring[part])
  return `PmSpring(${parts.map((part) => `${part}: ${value(part)}`).join(", ")})`
}

function timedOf(duration: TokenReference | number, curve: TokenReference | "linear"): string {
  const time = typeof duration === "number" ? `const ${milliseconds(duration)}` : constantOf(duration)
  return `PmTimed(duration: ${time}, curve: ${curve === "linear" ? "LookMotion.linear" : constantOf(curve)})`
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
      `the contract of ${contract.name}: ${motion.what} follows ${motion.follows}, which Flutter does not have`,
    )
  return leader
}

export function movementsOf(contract: Contract): Member[] {
  const movements = (contract.motion ?? []).filter(isHere)
  const names = namesOf(movements)
  return movements.map((motion) => {
    const { spring, duration, curve, from, to, values, at, delay, loop, reduced } = motion
    const looks = LOOKS.includes(property(motion))
    const unit = motion.unit ?? (PLAIN.includes(property(motion)) ? "none" : "px")
    const list = (numbers: number[]) => `const [${numbers.map(double).join(", ")}]`
    const fields: [string, string | undefined][] = [
      ["unit", `LookUnit.${unit}`],
      ["reduced", `LookReduced.${reduced ?? (looks ? "keep" : "jump")}`],
      ["transition", spring ? springOf(spring) : curve && timedOf(duration!, curve)],
      ["follows", motion.follows && names.get(leaderOf(motion, movements, contract))],
      ["from", from === undefined ? undefined : double(from)],
      ["to", to === undefined ? undefined : double(to)],
      ["values", values && list(values)],
      ["at", at && list(at)],
      ["delay", delay === undefined ? undefined : `const ${milliseconds(delay)}`],
      ["loop", loop ? "true" : undefined],
    ]
    const only = motion.if ? ` Only while ${condition(motion)}.` : ""
    const name = names.get(motion)!
    return {
      name,
      lines: [
        ...doc("  ", `\`${motion.what}\`. When ${motion.when}.${only}`),
        `  static final LookMotion ${name} = LookMotion(`,
        ...fields.flatMap(([field, value]) => (value === undefined ? [] : [`    ${field}: ${value},`])),
        "  );",
      ],
    }
  })
}

/** The type and the value of a number in Dart. A plain number that counts something is an int. */
function numberOf({ value, unit }: ContractNumber): [type: string, value: string] {
  if (unit === "ms") return ["Duration", milliseconds(value)]
  return unit === undefined && Number.isInteger(value) ? ["int", String(value)] : ["double", double(value)]
}

export const numbersOf = (contract: Contract): Member[] =>
  Object.entries(contract.numbers ?? {})
    .filter(([, number]) => isHere(number))
    .map(([name, number]) => {
      const [type, value] = numberOf(number)
      const about = number.about + (number.unit === "px/s" ? " In px per second." : "")
      return { name, lines: [...doc("  ", about), `  static const ${type} ${name} = ${value};`] }
    })
