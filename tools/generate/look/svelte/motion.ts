// The movements and the numbers of a contract as constants. The numbers of a token stand there
// themselves, because the behaviour layer moves with numbers and no theme changes them.

import type { Contract, Motion, TokenReference } from "../../../contracts/types"
import type { Token } from "../../tokens"
import { camel, capital, doc, literal, small } from "./ts"
import { isHere } from "./types"

/** The properties that keep their motion under reduced motion, unless the contract says otherwise. */
export const LOOKS = ["fill", "line", "ring", "color", "opacity", "text", "underline", "shadow"]
/** The properties whose values have no unit. */
export const PLAIN = [...LOOKS, "scale", "turn"]

const property = ({ what }: Motion) => what.split(".")[1]!

/** `multiple is false`, from the options that must hold. */
const condition = (motion: Motion) =>
  Object.entries(motion.if ?? {})
    .map(([option, value]) => `${option} is ${typeof value === "string" ? value : literal(value)}`)
    .join(" and ")

/**
 * The names of the movements: `controlScale` for `control.scale`. Where a contract has several of
 * one property, each also carries when it plays, and then what must hold.
 */
function namesOf(contract: Contract, movements: Motion[]): Map<Motion, string> {
  const steps = [
    (motion: Motion) => camel(motion.what),
    (motion: Motion) => capital(camel(`when ${motion.when}`)),
    (motion: Motion) => (motion.if ? capital(camel(`if ${condition(motion)}`)) : ""),
  ]
  const names = new Map<Motion, string>()
  const name = (alike: Motion[], before: string, [step, ...rest]: typeof steps) => {
    if (!step) throw new Error(`the contract of ${contract.name}: two movements would be called ${before}`)
    for (const [words, group] of Map.groupBy(alike, (motion) => before + step(motion)))
      if (group.length === 1) names.set(group[0]!, words)
      else name(group, words, rest)
  }
  name(movements, "", steps)
  return names
}

/** The movement whose progress another one takes: of those with that name, the one it plays with. */
function leaderOf(motion: Motion, movements: Motion[], contract: Contract): Motion {
  const alike = movements.filter((other) => other !== motion && other.what === motion.follows)
  const same = (other: Motion) => JSON.stringify(other.if) === JSON.stringify(motion.if)
  const together = alike.filter((other) => other.when === motion.when)
  const leader = together.find(same) ?? together[0] ?? alike.find(same) ?? alike[0]
  if (!leader)
    throw new Error(
      `the contract of ${contract.name}: ${motion.what} follows ${motion.follows}, which the web does not have`,
    )
  return leader
}

const LINEAR = [0, 0, 1, 1]

/** The movements of a contract, as `buttonMotion`. */
export function motionOf(contract: Contract, tokens: Map<string, Token>): string | undefined {
  const movements = (contract.motion ?? []).filter(isHere)
  if (movements.length === 0) return undefined

  const names = namesOf(contract, movements)
  /** The numbers behind a reference. A spring is a group of three tokens. */
  const numberOf = <T>(reference: TokenReference | T, step = ""): unknown =>
    typeof reference === "string" ? tokens.get(reference.slice(1, -1) + step)!.light : reference
  const transitionOf = ({ spring, duration, curve }: Motion) => {
    if (typeof spring === "string") {
      const [stiffness, damping, mass] = [".stiffness", ".damping", ".mass"].map((step) =>
        numberOf(spring, step),
      )
      return { stiffness, damping, mass }
    }
    if (spring) return { stiffness: spring.stiffness, damping: spring.damping, mass: spring.mass }
    if (curve === undefined) return undefined
    return { duration: numberOf(duration!), curve: curve === "linear" ? LINEAR : numberOf(curve) }
  }

  const written = movements.map((motion) => {
    const looks = LOOKS.includes(property(motion))
    const fields = {
      if: motion.if,
      unit: motion.unit ?? (PLAIN.includes(property(motion)) ? undefined : "px"),
      from: motion.from,
      to: motion.to,
      values: motion.values,
      at: motion.at,
      follows: motion.follows && names.get(leaderOf(motion, movements, contract)),
      transition: transitionOf(motion),
      delay: motion.delay,
      loop: motion.loop,
      reduced: motion.reduced ?? (looks ? "keep" : "jump"),
    }
    const only = motion.if ? ` Only while ${condition(motion)}.` : ""
    return [
      ...doc("  ", `\`${motion.what}\`, when ${motion.when}.${only}`),
      `  ${names.get(motion)!}: {`,
      ...Object.entries(fields).flatMap(([field, value]) =>
        value === undefined ? [] : [`    ${field}: ${literal(value)},`],
      ),
      "  },",
    ]
  })
  return [
    "/**",
    ` * The movements of ${contract.name}. \`transition\` is what the behaviour layer moves with, in ms, and`,
    " * `reduced` says what stays of a movement under reduced motion.",
    " */",
    `export const ${small(contract.name)}Motion = {`,
    ...written.flat(),
    "} as const",
  ].join("\n")
}

/** The numbers of a contract, as `buttonNumbers`. */
export function numbersOf(contract: Contract): string | undefined {
  const numbers = Object.entries(contract.numbers ?? {}).filter(([, number]) => isHere(number))
  if (numbers.length === 0) return undefined
  const units = { px: "In px.", ms: "In ms.", "px/s": "In px per second.", share: "A share of the whole." }
  return [
    `/** The numbers of ${contract.name}. */`,
    `export const ${small(contract.name)}Numbers = {`,
    ...numbers.flatMap(([name, { value, unit, about }]) => [
      ...doc("  ", unit ? `${about} ${units[unit]}` : about),
      `  ${name}: ${literal(value)},`,
    ]),
    "} as const",
  ].join("\n")
}
