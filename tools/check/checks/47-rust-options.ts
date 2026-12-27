// What `new` and `show` of each built component take in egui. `new` takes the required options in the
// order of its contract, then the value that changes, and `show` takes the main content as a closure
// behind `ui`. The compiler refuses a wrong call in the mounts of the gallery too, but it counts
// arguments and does not say which option is missing. Every other option is a method, and the compiler
// names one that is not there.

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

/** Where the parameters of a function begin, behind its name and the types between `<` and `>`. */
function parametersAt(code: string, from: number): number {
  const read = code.replaceAll("->", "  ")
  let depth = 0
  for (let at = from; at < read.length; at += 1) {
    if (read[at] === "<") depth += 1
    if (read[at] === ">") depth -= 1
    if (read[at] === "(" && depth === 0) return at
  }
  return read.length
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
    const found = new RegExp(`\\bfn\\s+${name}\\b`).exec(within(code, start - 1))
    if (!found) continue
    const at = start + found.index
    return { at, takes: namesOf(within(code, parametersAt(code, at + found[0].length))) }
  }
  return undefined
}

/** What is wrong with the functions that make and show a component, from its contract and its code. */
export function missingIn(contract: Contract, code: string): { line: number; reason: string }[] {
  const { name, required, twoForms, inside } = modelOf(contract)
  const wanted = required.map(({ rust }) => rust)
  const read = bare(code)
  const list = (names: string[]) => `(${names.join(", ")})`
  const none = (form: string) => ({ line: 1, reason: `${name} has no function \`${form}\`` })
  const lineOf = (at: number) => read.slice(0, at).split("\n").length
  const found = (twoForms ? ["new", "multiple"] : ["new"]).flatMap((form) => {
    const made = functionOf(read, name, form)
    if (!made) return [none(form)]
    const line = lineOf(made.at)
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

  if (inside) {
    const show = functionOf(read, name, "show")
    if (!show) found.push(none("show"))
    // The first is `ui`. The closure may have any name, because its caller never writes it.
    else if (show.takes.length < 2)
      found.push({
        line: lineOf(show.at),
        reason: `${name}::show does not take \`${inside.rust}\`, the main content of its contract, as a closure behind \`ui\``,
      })
  }
  return found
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
