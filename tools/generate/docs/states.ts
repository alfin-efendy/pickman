// The section on the states and the keys of a component: what a screen reader announces, which states
// change the look, how large the press area is, what the keyboard does, and the numbers behind it.

import type { Contract, ContractNumber } from "../../contracts/types"
import { AXES, branches } from "../../contracts/value"
import { and, blocks, bullets, code, or, platformsIn, prose, table } from "./text"
import { endOf, propertiesOf, readings } from "./values"

/** A role, or that there is none, with the words for when that holds. */
const roleIn = ({ when, end }: { when: string; end: string }): string =>
  (end === "none" ? "no role" : code(end)) + (when && ` (${when})`)

function announced(contract: Contract): string {
  const { access } = contract
  const names = [access.name ?? []].flat().map((name) => `its ${code(name)}`)
  const { none: without = [], role: named = [] } = Object.groupBy(
    readings<string>(access.role, contract),
    ({ end }) => (end === "none" ? "none" : "role"),
  )
  if (named.length === 0)
    return names.length === 0
      ? "A screen reader gets no role and no name for it."
      : `A screen reader gets no role for it. Its name is ${names.join(", or else ")}.`
  const as = `A screen reader announces it as ${or(named.map(roleIn))}`
  // Some words for a case already begin with "with" or "without".
  const cases = without.map(({ when }) => (when.startsWith("with") ? when : `while ${when}`))
  return [
    names.length === 0
      ? `${as}. It has no name of its own.`
      : `${as}, ${names.map((name) => `by ${name}`).join(", or else ")}.`,
    ...(cases.length > 0 ? [`It has no role ${or(cases)}.`] : []),
  ].join(" ")
}

/** The states and the choices that a value of a part names, in the order in which the later one wins. */
function statesInLook({ parts }: Contract): string[] {
  const found = new Set(
    Object.values(parts)
      .flatMap(propertiesOf)
      .flatMap(({ value }) => branches(value))
      .flatMap(({ axes }) => axes)
      .filter(({ axis }) => axis === "choice" || axis === "state")
      .map(({ entry }) => entry),
  )
  return [...AXES.choice, ...AXES.state].filter((state) => state !== "rest" && found.has(state))
}

const named = (states: string[]) => `the state${states.length === 1 ? "" : "s"} ${and(states)}`

function facts(contract: Contract): string {
  const { states = [], press, parts = {} } = contract.access
  const inLook = statesInLook(contract)
  const area = (press === undefined ? [] : readings(press, contract)).map(
    ({ when, end }) => `${endOf(end)} by ${endOf(end)}${when && ` (${when})`}`,
  )
  return bullets(
    [
      announced(contract),
      states.length > 0 ? `A screen reader announces ${named(states)}.` : "",
      inLook.length > 0 ? `Its look changes in ${named(inLook)}.` : "",
      states.length + inLook.length > 0
        ? ""
        : Object.values(parts).some((part) => part.states?.length)
          ? "It has no states of its own. Those of its parts stand in the table below."
          : "It has no states.",
      area.length > 0 ? `Its press area is at least ${and(area)}.` : "",
    ].filter(Boolean),
  )
}

const UNITS: Record<NonNullable<ContractNumber["unit"]>, string> = {
  px: "px",
  ms: "ms",
  "px/s": "px/s",
  share: "of the whole",
}

export function statesOf(contract: Contract): string {
  const { access, keys = [], numbers = {} } = contract
  const parts = Object.entries(access.parts ?? {})
  const listed = Object.entries(numbers)
  return blocks(
    facts(contract),
    parts.length > 0 &&
      table(
        ["Part", "Role", "Name", "States"],
        parts.map(([part, { role, name, states = [] }]) => [
          code(part),
          readings<string>(role, contract).map(roleIn).join("<br>"),
          name ? code(name) : "none",
          and(states) || "none",
        ]),
      ),
    keys.length === 0
      ? "It reacts to no key."
      : table(
          ["Key", "What it does", "Platforms"],
          keys.map(({ key, does, only }) => [
            key.split(", ").map(code).join(", "),
            prose(does),
            platformsIn(only),
          ]),
        ),
    listed.length > 0 &&
      table(
        ["Number", "Value", "Platforms", "What it is"],
        listed.map(([name, { value, unit, only, about }]) => [
          code(name),
          unit ? `${value} ${UNITS[unit]}` : String(value),
          platformsIn(only),
          prose(about),
        ]),
      ),
  )
}
