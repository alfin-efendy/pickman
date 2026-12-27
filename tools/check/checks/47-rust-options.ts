// What `new` of each built component takes in egui: the required options in the order of its contract,
// then the value that changes. The compiler refuses a wrong call in the mounts of the gallery too, but
// it counts arguments and does not say which option is missing. Every other option is a method, and
// the compiler names one that is not there.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { readDesign } from "../../contracts/read"
import { isBuilt, type Contract } from "../../contracts/types"
import { modelOf } from "../../generate/look/egui/model"
import type { CheckInput, CheckResult } from "../types"

export const part = "rust"

/** The code with a space for each sign of a comment or a text, so that every place stays where it is. */
const bare = (code: string): string =>
  code.replace(
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|r(#*)"[\s\S]*?"\1|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[^\n]|[^\\'\n])'/g,
    (text) => text.replace(/[^\n]/g, " "),
  )

/** What stands between the bracket at this place and the one that closes it. */
function within(code: string, from: number): string {
  let depth = 0
  for (let at = from; at < code.length; at += 1) {
    if ("([{".includes(code[at]!)) depth += 1
    if (")]}".includes(code[at]!)) depth -= 1
    if (depth === 0) return code.slice(from + 1, at)
  }
  return code.slice(from + 1)
}

/** The names of the parameters. A comma inside a type parts none of them. */
function namesOf(parameters: string): string[] {
  const names: string[] = []
  let depth = 0
  let one = ""
  for (const sign of `${parameters.replaceAll("->", "  ")},`) {
    if ("([{<".includes(sign)) depth += 1
    if (")]}>".includes(sign)) depth -= 1
    if (sign !== "," || depth > 0) {
      one += sign
      continue
    }
    const name = /^\s*(?:mut\s+)?(\w+)\s*:/.exec(one)?.[1]
    if (name) names.push(name)
    one = ""
  }
  return names
}

/** A function in an `impl` of the component itself, with its place in the code. */
function functionOf(
  code: string,
  component: string,
  name: string,
): { at: number; takes: string[] } | undefined {
  for (const block of code.matchAll(
    new RegExp(`\\bimpl\\b(?:<[^{}()]*?>)?\\s+${component}\\b(?:<[^{}()]*>)?\\s*\\{`, "g"),
  )) {
    const start = block.index + block[0].length
    const found = new RegExp(`\\bfn\\s+${name}\\b[^(]*\\(`).exec(within(code, start - 1))
    if (!found) continue
    const at = start + found.index
    return { at, takes: namesOf(within(code, at + found[0].length - 1)) }
  }
  return undefined
}

/** What is wrong with the functions that make a component, from its contract and its code. */
export function missingIn(contract: Contract, code: string): { line: number; reason: string }[] {
  const { name, required, twoForms } = modelOf(contract)
  const wanted = required.map(({ rust }) => rust)
  const read = bare(code)
  const list = (names: string[]) => `(${names.join(", ")})`
  return (twoForms ? ["new", "multiple"] : ["new"]).flatMap((form) => {
    const made = functionOf(read, name, form)
    if (!made) return [{ line: 1, reason: `${name} has no function \`${form}\`` }]
    const line = read.slice(0, made.at).split("\n").length
    const missing = wanted.filter((option) => !made.takes.includes(option))
    const more = made.takes.filter((option) => !wanted.includes(option))
    const reasons = [
      ...missing.map((option) => `does not take \`${option}\`, which its contract requires`),
      ...more.map((option) => `takes \`${option}\`, which is no required option of its contract`),
    ]
    if (reasons.length === 0 && made.takes.join() !== wanted.join())
      reasons.push(`takes ${list(made.takes)}, and its contract gives the order ${list(wanted)}`)
    return reasons.map((reason) => ({ line, reason: `${name}::${form} ${reason}` }))
  })
}

export function run(input: CheckInput): CheckResult {
  // What is wrong with a contract itself is said by the part design.
  const { contracts } = readDesign(join(input.root, "design"))
  const failures = contracts
    .filter((contract) => isBuilt(contract, "egui"))
    .flatMap((contract) => {
      const place = `rust/crates/egui/src/components/${modelOf(contract).module}.rs`
      const file = join(input.root, ...place.split("/"))
      if (!existsSync(file))
        return [{ place, reason: `${contract.name} is built in egui, and its code is missing` }]
      return missingIn(contract, readFileSync(file, "utf8")).map(({ line, reason }) => ({
        place: `${place}:${line}`,
        reason,
      }))
    })
  return { failures, notes: [] }
}
