// What a case expects, compared with what the runner found. Each difference is one line that says both.

import type { Page } from "@playwright/test"

import type { AccessTree, Contract, Expectation } from "../../../../tools/contracts/types"
import { readTree, type Access, type Tree } from "./access"
import type { Stage } from "./page"

/** The page of the runner puts it there. */
declare const stage: Stage

/** What came out of a case beside what stands on the page. */
type Outcome = {
  contract: Contract
  page: Page
  options: { [option: string]: unknown }
  events: unknown[][]
  said: string[]
  /** Read only for a case that asks for it. */
  tree: () => Promise<Tree>
}

/** How far a size and a place may be from what the case says, in px. */
const TOLERANCE = 0.5

const MISSING = "there is no such part on the page"
const UNKNOWN = "the runner does not know this key"

/** One function for each key of `expect`. Each gives the faults that it finds. */
const COMPARE: { [key in keyof Expectation]-?: (expected: never, outcome: Outcome) => Promise<string[]> } = {
  options: async (expected: NonNullable<Expectation["options"]>, { options, contract }) =>
    // An option that the component has set to null is not its default.
    each(expected, async (name) => (name in options ? options[name] : contract.options[name]?.default)),

  events: async (expected: NonNullable<Expectation["events"]>, { events }) => eventsOf(expected, events),

  focus: async (expected: Expectation["focus"], { page }) => {
    const found = await page.evaluate(() => stage.focusedPart())
    return found === expected ? [] : [`expected ${expected ?? "nothing"}, found ${found ?? "nothing"}`]
  },

  visible: async (expected: NonNullable<Expectation["visible"]>, { page }) =>
    each(expected, (name) => page.evaluate((name) => stage.isSeen(name), name)),

  access: async (expected: AccessTree, { contract, tree }) => {
    const roles = rolesIn(expected.role ?? contract.access.role)
    return accessOf(expected, await (await tree()).ofComponent(roles))
  },

  accessOf: async (expected: NonNullable<Expectation["accessOf"]>, { page, tree }) =>
    ofParts(expected, page, async (name, access) => accessOf(access, await (await tree()).ofPart(name))),

  announced: async (expected: string[], { said }) => one(expected, said),

  selection: async (expected: string, { page }) =>
    one(expected, (await page.evaluate(() => stage.selectedText())) ?? undefined),

  size: async (expected: NonNullable<Expectation["size"]>, { page }) =>
    ofParts(expected, page, async (_, size, box) => {
      const found = new Map([
        ["width", box.right - box.left],
        ["height", box.bottom - box.top],
      ])
      return Object.entries(size).flatMap(([way, value]) => {
        const is = found.get(way)
        if (is === undefined) return [`${way}: ${UNKNOWN}`]
        return Math.abs(is - value) <= TOLERANCE ? [] : [`${way}: expected ${value}, found ${rounded(is)}`]
      })
    }),

  place: async (expected: NonNullable<Expectation["place"]>, { page }) => {
    const faults = await Promise.all(expected.map((relation) => placeOf(relation, page)))
    return faults.filter((fault) => fault !== undefined)
  },

  moving: async (expected: boolean, { page }) =>
    one(expected, await page.evaluate(() => stage.asksForFrames())),
}

export async function compare(expected: Expectation, contract: Contract, page: Page): Promise<string[]> {
  let read: Promise<Tree> | undefined
  const { options, events, said } = await page.evaluate(() => stage.outcome())
  const outcome: Outcome = {
    contract,
    page,
    options,
    events,
    said,
    tree: () => (read ??= readTree(page, contract)),
  }

  const faults: string[] = []
  // In the order of the list above, whatever the order of the case.
  for (const [key, compareOne] of Object.entries(COMPARE)) {
    if (!(key in expected)) continue
    const found = await compareOne(expected[key as keyof Expectation] as never, outcome)
    faults.push(...found.map((fault) => `${key}: ${fault}`))
  }
  const unknown = Object.keys(expected).filter((key) => !(key in COMPARE))
  return [...faults, ...unknown.map((key) => `${key}: ${UNKNOWN}`)]
}

/** A value as JSON writes it. What JSON cannot write is nothing, and not null, which is a value. */
function shown(value: unknown): string {
  if (value === undefined) return "nothing"
  if (typeof value === "string") return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(shown).join(",")}]`
  if (typeof value !== "object" || value === null) return String(value)
  const fields = Object.entries(value).map(([name, field]) => `${JSON.stringify(name)}:${shown(field)}`)
  return `{${fields.join(",")}}`
}

const differs = (expected: unknown, found: unknown) => `expected ${shown(expected)}, found ${shown(found)}`

const one = (expected: unknown, found: unknown): string[] =>
  equal(expected, found) ? [] : [differs(expected, found)]

async function each(
  expected: { [name: string]: unknown },
  find: (name: string) => Promise<unknown>,
): Promise<string[]> {
  const faults: string[] = []
  for (const [name, value] of Object.entries(expected))
    faults.push(...one(value, await find(name)).map((fault) => `${name}: ${fault}`))
  return faults
}

type Box = NonNullable<ReturnType<Stage["boxOf"]>>

const boxOf = async (name: string, page: Page): Promise<Box | undefined> =>
  (await page.evaluate((name) => stage.boxOf(name), name)) ?? undefined

/** The same for something that each part of a map has. */
async function ofParts<Expected>(
  expected: { [part: string]: Expected },
  page: Page,
  compareOne: (name: string, expected: Expected, box: Box) => Promise<string[]>,
): Promise<string[]> {
  const faults: string[] = []
  for (const [name, value] of Object.entries(expected)) {
    const box = await boxOf(name, page)
    const found = box ? await compareOne(name, value, box) : [MISSING]
    faults.push(...found.map((fault) => `${name}: ${fault}`))
  }
  return faults
}

function eventsOf(expected: unknown[][], found: unknown[][]): string[] {
  if (equal(expected, found)) return []
  const tooMany = [...found]
  const missing = expected.filter((event) => {
    const at = tooMany.findIndex((other) => equal(event, other))
    if (at >= 0) tooMany.splice(at, 1)
    return at < 0
  })
  const why = [
    ...missing.map((event) => `${shown(event)} is missing`),
    ...tooMany.map((event) => `${shown(event)} is too many`),
  ]
  return [`${differs(expected, found)}: ${why.length === 0 ? "they are out of order" : why.join(", ")}`]
}

/** Every role that a component can have: one, or those of a map along an option. */
function rolesIn(role: Contract["access"]["role"]): string[] {
  return typeof role === "string"
    ? [role]
    : Object.values(role).flatMap((of) => Object.values(of).flatMap(rolesIn))
}

const accessOf = (expected: AccessTree, access: Access | undefined): string[] =>
  Object.entries(expected).flatMap(([key, value]) => {
    const found = access?.[key as keyof AccessTree]
    // What has no role is announced without one, and so is what is not announced at all.
    if (key === "role" && value === "none" && found === undefined) return []
    return one(value, found).map((fault) => `${key}: ${fault}`)
  })

async function placeOf(
  [name, how, other]: NonNullable<Expectation["place"]>[number],
  page: Page,
): Promise<string | undefined> {
  const said = `expected ${name} ${how} ${other}`
  const [a, b] = [await boxOf(name, page), await boxOf(other, page)]
  if (!a || !b) return `${said}: there is no part ${a ? other : name} on the page`
  const isLeft = a.right <= b.left + TOLERANCE
  const isRight = a.left >= b.right - TOLERANCE
  const holds = {
    above: a.bottom <= b.top + TOLERANCE,
    below: a.top >= b.bottom - TOLERANCE,
    before: b.isRightToLeft ? isRight : isLeft,
    after: b.isRightToLeft ? isLeft : isRight,
    inside:
      a.left >= b.left - TOLERANCE &&
      a.top >= b.top - TOLERANCE &&
      a.right <= b.right + TOLERANCE &&
      a.bottom <= b.bottom + TOLERANCE,
  }
  return holds[how] ? undefined : `${said}, found ${name} at ${written(a)} and ${other} at ${written(b)}`
}

const rounded = (value: number) => Math.round(value * 100) / 100

const written = ({ left, top, right, bottom }: Box) =>
  `${rounded(left)}, ${rounded(top)} to ${rounded(right)}, ${rounded(bottom)}`

/** Whether two values as JSON holds them are the same. The order of the names in an object does not count. */
function equal(one: unknown, other: unknown): boolean {
  if (typeof one !== "object" || typeof other !== "object" || one === null || other === null)
    return one === other
  if (Array.isArray(one) !== Array.isArray(other)) return false
  const names = Object.keys(one)
  return (
    names.length === Object.keys(other).length &&
    names.every((name) => name in other && equal(one[name as never], other[name as never]))
  )
}
