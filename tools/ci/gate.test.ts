import { describe, expect, test } from "bun:test"
import { join } from "node:path"

import { gate, type Verdict } from "./gate"

const job = (run: boolean) => ({ run, checks: [], shares: [] })
const plan = { jobs: { static: job(true), browser: job(false) }, join: [] }
const needs = (statics: string, browser = "skipped") => ({
  plan: { result: "success", outputs: {} },
  static: { result: statics, outputs: {} },
  browser: { result: browser, outputs: {} },
})

describe("the gate", () => {
  test("passes when each selected job succeeded and the others were skipped", () => {
    expect(gate(plan, needs("success"))).toEqual({ passed: true, faults: [] })
  })

  test.each([
    ["failure", "static ended with failure."],
    ["cancelled", "static ended with cancelled."],
    ["skipped", "static was skipped, although Plan selected it."],
  ])("does not pass when a selected job ended with %s, and names it", (result, fault) => {
    expect(gate(plan, needs(result))).toEqual({ passed: false, faults: [fault] })
  })

  test.each(["failure", "cancelled"])(
    "does not pass when a job that was not selected ended with %s",
    (result) => {
      expect(gate(plan, needs("success", result))).toEqual({
        passed: false,
        faults: [`browser ended with ${result}.`],
      })
    },
  )

  test("does not pass when a selected job has no result", () => {
    const { static: _, ...others } = needs("success")
    expect(gate(plan, others)).toEqual({
      passed: false,
      faults: ["static has no result, although Plan selected it."],
    })
  })

  test("does not pass when a job that the plan does not know was skipped", () => {
    expect(gate(plan, { ...needs("success"), extra: { result: "skipped" } })).toEqual({
      passed: false,
      faults: ["extra was skipped, and Plan did not say that it need not run."],
    })
  })

  test("does not pass when Plan itself failed and gave no plan", () => {
    const verdict = gate(undefined, { plan: { result: "failure" }, static: { result: "skipped" } })
    expect(verdict.passed).toBe(false)
    expect(verdict.faults).toContain("There is no plan with jobs.")
    expect(verdict.faults).toContain("plan ended with failure.")
  })

  test.each([[{}], [{ jobs: {} }], [null]])("does not pass with the plan %p", (broken) => {
    expect(gate(broken, needs("success", "success")).passed).toBe(false)
  })

  test.each([[{}], [null], [undefined]])("does not pass with the results %p", (results) => {
    expect(gate(plan, results).passed).toBe(false)
  })
})

describe("bun tools/ci/gate.ts", () => {
  const run = (planned: string, results: string) => {
    const done = Bun.spawnSync([
      process.execPath,
      join(import.meta.dir, "gate.ts"),
      "--plan",
      planned,
      "--results",
      results,
    ])
    return { code: done.exitCode, verdict: JSON.parse(done.stdout.toString()) as Verdict }
  }

  test("ends with 0 when the gate passes", () => {
    expect(run(JSON.stringify(plan), JSON.stringify(needs("success")))).toEqual({
      code: 0,
      verdict: { passed: true, faults: [] },
    })
  })

  test("ends with 1 when it does not", () => {
    const done = run(JSON.stringify(plan), JSON.stringify(needs("failure")))
    expect(done).toMatchObject({ code: 1, verdict: { passed: false } })
  })

  test("ends with 1 for a plan that is no JSON", () => {
    const done = run("", JSON.stringify(needs("success")))
    expect(done.code).toBe(1)
    expect(done.verdict.faults).toContain("There is no plan with jobs.")
  })
})
