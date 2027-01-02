// The records of the cases, as the tests of a platform write them below build/cases/.

import { existsSync, readFileSync } from "node:fs"

export type CaseRecord = { name: string; result: "passed" | "failed" | "left out"; reason?: string }

/** The cases that one file of records holds, and none when the file is not there. */
export function casesAt(path: string): CaseRecord[] {
  if (!existsSync(path)) return []
  return (JSON.parse(readFileSync(path, "utf8")) as { cases: CaseRecord[] }).cases
}
