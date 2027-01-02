// Every built component of the web takes `...rest }: Props<ButtonOptions>` and hands on
// `rest satisfies Rest<ButtonOptions>`. The type check then names each option of the contract that the
// component has forgotten; without it, a forgotten option would go to the element as an attribute, and
// nobody would see it. Nothing may stand between the two: the type check takes a cast with `as`, also
// one in a variable of its own, even while the option is still there.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { readDesign } from "../../contracts/read"
import { componentNamed } from "../../contracts/names"
import { isBuilt } from "../../contracts/types"
import { tracked } from "../tracked"
import type { CheckInput, CheckResult } from "../types"

export const part = "web"

/** Takes out every comment in one pass, so that none begins inside another. The space before a `//` stays. */
const withoutComments = (text: string) => text.replace(/<!--[^]*?-->|\/\*[^]*?\*\/|(^|\s)\/\/.*$/gm, "$1")

export function run(input: CheckInput): CheckResult {
  const design = join(input.root, "design")
  if (!existsSync(design)) return { failures: [], notes: ["there is no design/ to read contracts from"] }

  // What is wrong in a contract is reported by the part `design`.
  const failures = readDesign(design)
    .contracts.filter((contract) => isBuilt(contract, "web"))
    // An application calls a Toast and gives it no attributes.
    .filter(({ name }) => !componentNamed(name)!.called)
    .flatMap(({ name }) => {
      const folder = `web/svelte/src/${componentNamed(name)!.file}`
      const options = `<\\s*${name}Options\\b`
      // Prettier puts the script before the elements, so the rest is always named first.
      const held = new RegExp(
        `\\.\\.\\.(\\w+)\\s*\\}\\s*:\\s*Props${options}[^]*\\b\\1\\s+satisfies\\s+Rest${options}`,
      )
      const holds = tracked(input.root)
        .filter((file) => file.startsWith(`${folder}/`) && file.endsWith(".svelte"))
        .map((file) => join(input.root, ...file.split("/")))
        .some((file) => existsSync(file) && held.test(withoutComments(readFileSync(file, "utf8"))))
      if (holds) return []
      const reason = `no component here takes \`...rest }: Props<${name}Options>\` and hands on \`rest satisfies Rest<${name}Options>\` with nothing between the two, so an option that it forgets is not found`
      return [{ place: folder, reason }]
    })
  return { failures, notes: [] }
}
