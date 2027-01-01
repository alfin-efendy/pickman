import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { faultsOf, readChecks, readJobs, type Jobs } from "./jobs"
import { TRIAL_CHECKS } from "./checks-of-a-test"

const faults = (jobs: Jobs) => faultsOf(jobs, TRIAL_CHECKS)

const folder = mkdtempSync(join(tmpdir(), "pickman-jobs-"))
afterAll(() => rmSync(folder, { recursive: true, force: true }))

/** What is wrong with a made-up jobs.json. */
const faultsIn = (name: string, text: string) => {
  const file = join(folder, name)
  writeFileSync(file, text)
  return faults(readJobs(file))
}

describe("jobs.json", () => {
  test("of this checkout has no fault", async () => {
    const checks = await readChecks()
    expect(checks.map((check) => check.name)).toContain("24-web-browser")
    expect(Object.keys(readJobs())).not.toHaveLength(0)
    expect(faultsOf(readJobs(), checks)).toEqual([])
  })

  test("is refused with a check in two jobs, also when one takes it by its part", () => {
    const text = `{ "static": { "parts": ["design"] }, "tools": { "checks": ["12-design-md"] } }`
    expect(faultsIn("twice.json", text)).toEqual(["12-design-md stands in two jobs: static and tools."])
  })

  test("is refused with a name that is no check", () => {
    const text = `{ "tools": { "checks": ["23-web-test"] } }`
    expect(faultsIn("name.json", text)).toEqual(["tools names 23-web-test, which is no check."])
  })

  test("is refused with two shares in a job without a check that can be split", () => {
    const text = `{ "tools": { "checks": ["23-web-tests"], "shares": { "private": 1, "public": 2 } } }`
    expect(faultsIn("shares.json", text)).toEqual([
      "tools has more than one share, and none of its checks can be split.",
    ])
  })

  test("takes two shares in a job with a check that can be split", () => {
    const shares = { private: 1, public: 2 }
    expect(faults({ browser: { checks: ["24-web-browser"], shares } })).toEqual([])
  })

  test("is refused with a check that reads records in a job", () => {
    expect(faults({ rust: { checks: ["49-rust-sweeps"] } })).toEqual([
      "rust names 49-rust-sweeps, which reads records and belongs to the join.",
    ])
    expect(faults({ rust: { parts: ["rust"] } })).toEqual([])
  })

  test.each([0, 1.5])("is refused with %p shares", (count) => {
    const shares = { private: count, public: 1 }
    expect(faults({ browser: { checks: ["24-web-browser"], shares } })).toEqual([
      "browser has a number of shares that is not a whole number above 0.",
    ])
  })

  test("is refused with a part that is none", () => {
    expect(faults({ static: { parts: ["qualty" as "quality"] } })).toEqual([
      "static names the part qualty, which is none.",
    ])
  })

  test("is refused with a job called rest, which holds what no job names", () => {
    expect(faults({ rest: { checks: ["23-web-tests"] } })).toEqual([
      "rest is the job of the checks that no job names, and cannot be set.",
    ])
  })
})
