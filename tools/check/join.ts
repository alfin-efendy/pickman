// The records of the shares of the tests, put together below build/ as one run would have left them, for
// `bun run check --join <folder>`. The folder holds one folder for each share, of any name, with cases/ and
// sweeps/ in it as they stood below build/. It needs Bun alone.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join, relative } from "node:path"

const KINDS = ["cases", "sweeps"]

type CaseRecord = { name: string; result: "passed" | "failed" | "left out"; reason?: string }

/** What a share wrote of the cases of one component, or of one sweep. */
type Written = {
  cases?: CaseRecord[]
  examples?: number
  leftOut?: number
  failures?: unknown[]
}

/** Which of two results of one case counts: the higher. */
const RANK = { "left out": 0, passed: 1, failed: 2 }

/**
 * Two records of one file. The cases are merged by their names, and a failed result counts. A sweep belongs to
 * one share as a whole; where two shares wrote one all the same, no fault of either is lost.
 */
function merged(one: Written, other: Written): Written {
  if (one.cases !== undefined && other.cases !== undefined) {
    const cases = new Map(one.cases.map((record) => [record.name, record]))
    for (const record of other.cases) {
      const before = cases.get(record.name)
      if (before === undefined || RANK[record.result] > RANK[before.result]) cases.set(record.name, record)
    }
    return { ...one, cases: [...cases.values()] }
  }
  return {
    ...one,
    examples: Math.max(one.examples ?? 0, other.examples ?? 0),
    leftOut: Math.max(one.leftOut ?? 0, other.leftOut ?? 0),
    failures: [...(one.failures ?? []), ...(other.failures ?? [])],
  }
}

/** The JSON files below a folder, by their paths from it. */
const recordsIn = (folder: string): string[] =>
  existsSync(folder)
    ? readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((path) => path.endsWith(".json"))
        .sort()
    : []

function load(root: string, file: string): Written {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Written
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error)
    throw new Error(`the record ${relative(root, file).replaceAll("\\", "/")} cannot be read: ${why}`)
  }
}

export function joinRecords(root: string, folder: string): void {
  // Every record is read before the first one is written, so the folder may stand below build/.
  const records = new Map<string, Written>()
  const shares = readdirSync(folder)
    .map((name) => join(folder, name))
    .filter((share) => statSync(share).isDirectory())
    .sort()
  for (const share of shares) {
    for (const kind of KINDS) {
      for (const path of recordsIn(join(share, kind))) {
        const record = load(root, join(share, kind, path))
        const at = join(kind, path)
        const before = records.get(at)
        records.set(at, before === undefined ? record : merged(before, record))
      }
    }
  }
  // What an earlier run wrote must not stand for what no share recorded.
  for (const kind of KINDS) rmSync(join(root, "build", kind), { recursive: true, force: true })
  for (const [at, record] of records) {
    const file = join(root, "build", at)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify(record, undefined, 2)}\n`)
  }
}
