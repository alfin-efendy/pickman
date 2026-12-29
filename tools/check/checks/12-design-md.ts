// DESIGN.md holds two groups of values that are written by hand, motion and components. Each value
// in them has to be the value of a token. The five groups the generator writes are compared byte
// by byte by 11-design-generated.ts.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { formatColor, parseColor } from "../../../web/svelte/src/behavior/accent"
import { readTokens, type ColorValue, type Token } from "../../generate/tokens"
import { PATH, groupsOf, splitDesign, type Entries } from "../../generate/writers/design-md"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "design"

type Tokens = Map<string, Token>

const isGroup = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** The values of the tokens whose names start this way, as DESIGN.md writes them. */
function written(tokens: Tokens, start: string, write: (value: Token["light"]) => string): Set<string> {
  const found = [...tokens.values()].filter((token) => token.name.startsWith(start))
  return new Set(found.flatMap((token) => [write(token.light), write(token.dark)]))
}

const px = (value: Token["light"]) => `${String(value)}px`

/** `#EE343B` as `#ee343b`; a text that is no colour is the value of no token either. */
function normalColor(value: string): string | undefined {
  try {
    return formatColor(parseColor(value))
  } catch {
    return undefined
  }
}

/** Whether a reference such as {colors.light.primary} points at an entry of that group. */
function pointsInto(groups: Record<string, Entries>, group: string, path: string): boolean {
  const steps = path.split(".")
  if (steps[0] !== group) return false
  let found: string | Entries | undefined = groups
  for (const step of steps) {
    if (typeof found !== "object" || !Object.hasOwn(found, step)) return false
    found = found[step]
  }
  // A style of typography is a whole of five values; everywhere else an entry is one value.
  return group === "typography" ? steps.length === 2 : typeof found === "string"
}

/** Whether a value of a component is the value of a token of the kind that its property takes. */
function componentValues(tokens: Tokens): (property: string, value: string) => boolean {
  const groups = groupsOf(tokens)
  const colors = written(tokens, "color.", (value) => formatColor(value as ColorValue))
  const radii = written(tokens, "radius.", px)
  const spaces = written(tokens, "space.", px)
  const heights = written(tokens, "control.", px)

  return (property, value) => {
    const reference = /^\{(.+)\}$/.exec(value)?.[1]
    if (property.endsWith("Color")) {
      if (reference) return pointsInto(groups, "colors", reference)
      const color = normalColor(value)
      return color !== undefined && colors.has(color)
    }
    if (property === "typography")
      return reference !== undefined && pointsInto(groups, "typography", reference)
    if (property === "rounded") return reference ? pointsInto(groups, "rounded", reference) : radii.has(value)
    if (reference) return pointsInto(groups, "spacing", reference)
    if (property === "padding") return value.split(" ").every((one) => one === "0" || spaces.has(one))
    return heights.has(value) || spaces.has(value)
  }
}

function motionValues(tokens: Tokens): (property: string, value: string) => boolean {
  const durations = written(tokens, "motion.duration.", (value) => `${String(value)}ms`)
  const curves = written(
    tokens,
    "motion.curve.",
    (value) => `cubic-bezier(${(value as number[]).join(", ")})`,
  )
  return (property, value) => (property === "duration" ? durations : curves).has(value)
}

export function run(input: CheckInput): CheckResult {
  const file = join(input.root, PATH)
  if (!existsSync(file)) return { failures: [{ place: PATH, reason: "this file is missing" }], notes: [] }

  const tokens = readTokens(join(input.root, "design"))
  const front = Bun.YAML.parse(splitDesign(readFileSync(file, "utf8")).front)
  const failures: Failure[] = []
  const fail = (reason: string) => failures.push({ place: PATH, reason })

  for (const [group, holds] of [
    ["motion", motionValues(tokens)],
    ["components", componentValues(tokens)],
  ] as const) {
    const entries = isGroup(front) ? front[group] : undefined
    if (!isGroup(entries)) {
      fail(`the front matter has no group ${group}`)
      continue
    }
    for (const [name, values] of Object.entries(entries)) {
      if (!isGroup(values)) {
        fail(`${group}.${name} holds no values`)
        continue
      }
      for (const [property, value] of Object.entries(values))
        if (!holds(property, String(value)))
          fail(`${group}.${name}.${property} is ${String(value)}, and no token has it`)
    }
  }
  return { failures, notes: [] }
}
