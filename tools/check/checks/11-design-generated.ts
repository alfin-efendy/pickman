// Generated files are committed, so the check compares each of them, byte by byte, with what
// `bun run generate` would write. One changed letter is a difference.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { plan } from "../../generate/run"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "design"

export async function run(input: CheckInput): Promise<CheckResult> {
  const { files, refusals } = await plan({ root: input.root, designRoot: join(input.root, "design") })
  if (refusals.length > 0) {
    // The generator refuses these tokens, so there is nothing to compare them with.
    return {
      failures: refusals.map((refusal) => ({
        place: refusal.place,
        reason: `${refusal.reason}. bun run generate writes nothing while this stands.`,
      })),
      notes: [],
    }
  }

  const failures: Failure[] = []
  for (const file of files) {
    const place = join(input.root, ...file.path.split("/"))
    let standing: Buffer | undefined
    try {
      standing = readFileSync(place)
    } catch {
      standing = undefined
    }
    if (standing === undefined) {
      failures.push({ place: file.path, reason: "this generated file is missing. Run `bun run generate`." })
      continue
    }
    if (!standing.equals(Buffer.from(file.content, "utf8"))) {
      failures.push({
        place: file.path,
        reason: "differs from what the generator writes, byte by byte. Run `bun run generate`.",
      })
    }
  }
  return { failures, notes: [] }
}
