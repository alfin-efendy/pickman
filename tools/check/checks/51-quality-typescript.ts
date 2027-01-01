// The lint and the complexity of TypeScript: a warning or an error of `bun lint` with its default rules
// fails, and so does a function of the product code with a cyclomatic complexity above the limit. Generated
// files are not read. A finding is accepted by a comment that switches off that one rule, with the reason:
// `// eslint-disable-next-line <rule>` above its line.

import { existsSync, realpathSync } from "node:fs"
import { join } from "node:path"

import { placeIn } from "../place"
import { BUN, brokeDownReason, start } from "../tool"
import { tracked } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"
import { productCode, withoutGenerated } from "../../quality/product"

export const part = "quality"

const LIMIT = 20
const ENDINGS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"]
/** Files for each start of the tool, so that a command of Windows can hold their names. */
const BATCH = 200

type Said = {
  filePath: string
  messages: { ruleId: string | null; message: string; line?: number }[]
}

/** What `bun lint` says of these files, one entry for each. */
function lint(root: string, files: string[]): Said[] {
  const command = [BUN, "lint", "--no-script", "--rule", `complexity: [error, ${LIMIT}]`, "-f", "json"]
  const ran = start([...command, ...files], { cwd: root })
  // 0 without an error, 1 with one. Anything else, or no entry for each file, and it has not looked.
  const said = ran.code === 0 || ran.code === 1 ? (JSON.parse(ran.out) as Said[]) : []
  if (said.length !== files.length) throw new Error(brokeDownReason("bun lint", ran))
  return said
}

export function run({ root }: CheckInput): CheckResult {
  const files = withoutGenerated(
    root,
    // A file that somebody took away without telling git is not there to be read.
    tracked(root).filter(
      (path) => ENDINGS.some((ending) => path.endsWith(ending)) && existsSync(join(root, path)),
    ),
  )
  // The limit holds for the product code only; the default rules hold for tests too.
  const limited = new Set(productCode(root, ENDINGS))
  const failures: Failure[] = []
  for (let from = 0; from < files.length; from += BATCH) {
    // The tool writes whole paths, and it writes the one of the folder it ran in without its links.
    for (const { filePath, messages } of lint(root, files.slice(from, from + BATCH))) {
      const path = placeIn(realpathSync(root), filePath)
      for (const { ruleId, message, line } of messages) {
        if (ruleId === "complexity" && !limited.has(path)) continue
        failures.push({ place: `${path}:${line ?? 1}`, reason: ruleId ? `${message} (${ruleId})` : message })
      }
    }
  }
  return { failures, notes: [] }
}
