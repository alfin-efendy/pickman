// Unused TypeScript and Svelte: a file, an export, a type or a dependency that nothing uses fails,
// unless .knip-suppressions.json names it. knip finds them, and knip.ts says what it reads and which
// of its findings are false alarms.
//
//   bun x knip --suppress-all
//
// records what stands unused now. A recorded finding that is taken away leaves an entry behind, which
// fails nothing. What knip finds in a file that git does not track is a note.

import { join } from "node:path"

import { BUN, brokeDownReason, notInstalled, start } from "../tool"
import { byTracked, type Finding } from "../tracked"
import type { CheckInput, CheckResult } from "../types"

export const part = "quality"

type Item = { name: string; line?: number }
/** What knip says of one file: its path, and a list for each kind of finding. */
type Issues = { file: string } & Record<string, unknown>

/** The kinds of knip in words. Another one is named as knip names it. */
const KINDS: Record<string, string> = {
  files: "file",
  dependencies: "dependency",
  devDependencies: "development dependency",
  optionalPeerDependencies: "optional peer dependency",
  exports: "export",
  nsExports: "export",
  types: "type",
  nsTypes: "type",
  enumMembers: "member of an enum",
  namespaceMembers: "member of a namespace",
}

function reasonFor(kind: string, name: string): string {
  const what =
    kind in KINDS
      ? `the ${KINDS[kind]} ${kind === "files" ? "" : `${name} `}is used by nothing`
      : `knip says ${kind} of ${name}`
  return `${what}. Take it away, or accept it as "The part quality" in AGENTS.md says.`
}

function findingsOf({ file, ...kinds }: Issues): Finding[] {
  return Object.entries(kinds).flatMap(([kind, found]) =>
    // Of a name that is exported twice, knip gives a list of its places.
    (found as (Item | Item[])[]).map((item) => {
      const all = [item].flat()
      const line = all[0]!.line
      return {
        file,
        ...(line === undefined ? {} : { at: String(line) }),
        reason: reasonFor(kind, all.map((one) => one.name).join(" and ")),
      }
    }),
  )
}

export function run({ root }: CheckInput): CheckResult {
  const missing = notInstalled(root, ["knip"])
  if (missing.length > 0) return { failures: missing, notes: [] }
  const knip = join(root, "node_modules", "knip", "bin", "knip.js")
  const ran = start([BUN, knip, "--no-progress", "--reporter", "json"], { cwd: root })
  const broken = { failures: [{ place: "knip", reason: brokeDownReason("knip", ran) }], notes: [] }
  // It ends with 1 for its findings.
  if (ran.code !== 0 && ran.code !== 1) return broken
  let findings: Finding[]
  try {
    findings = (JSON.parse(ran.out) as { issues: Issues[] }).issues.flatMap(findingsOf)
  } catch {
    return broken
  }
  return ran.code === 1 && findings.length === 0 ? broken : byTracked(root, findings)
}
