import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, sandbox } from "../sandbox"
import type { Versions } from "../types"
import { run } from "./29-web-cases"

afterEach(removeSandboxes)

type Case = { name: string; result: string; reason?: string }

const versions = { svelte: { oldest: "5.46.4", newest: "5.63.0" } } as Versions

const contract = (web: true | string, cases: { it: string; only?: string[] }[]) =>
  JSON.stringify({ name: "Spinner", platforms: { web, flutter: true, egui: true }, cases })

/** What the check says of a contract and of what the runner wrote for each Svelte. */
const check = (contract: string, ran: { [svelte: string]: Case[] } = {}) => {
  const records = Object.entries(ran).map(([svelte, cases]) => [
    `build/cases/web/svelte-${svelte}/spinner.json`,
    JSON.stringify({ component: "spinner", platform: "web", cases }),
  ])
  const write = { "design/components/spinner.json": contract, ...Object.fromEntries(records) }
  return run({ root: sandbox({ write, modules: false }), versions })
}

const place = "design/components/spinner.json"
const passed = [{ name: "is announced", result: "passed" }]

describe("the check for the cases on the web", () => {
  test("names each case with its component and with both Sveltes, and says why one was left out", () => {
    const cases = [{ it: "is announced" }, { it: "drags", only: ["flutter"] }]
    const ran = [...passed, { name: "drags", result: "left out", reason: "only on flutter" }]
    expect(check(contract(true, cases), { "5.46.4": ran, "5.63.0": ran })).toEqual({
      failures: [],
      notes: [
        "Spinner: passed, is announced (Svelte 5.46.4 and 5.63.0)",
        "Spinner: left out, drags (only on flutter)",
      ],
    })
  })

  test("fails for a case that failed with one Svelte, and says with which", () => {
    const failed = [{ name: "is announced", result: "failed", reason: "access: name: found nothing" }]
    expect(check(contract(true, [{ it: "is announced" }]), { "5.46.4": failed, "5.63.0": passed })).toEqual({
      failures: [
        {
          place,
          reason: 'Spinner "is announced" failed on the web with Svelte 5.46.4: access: name: found nothing',
        },
      ],
      notes: [],
    })
  })

  test("fails for a case that did not run, also with one Svelte alone", () => {
    const cases = [{ it: "is announced" }]
    expect(check(contract(true, cases), { "5.63.0": passed }).failures).toEqual([
      { place, reason: 'Spinner "is announced" did not run on the web with Svelte 5.46.4' },
    ])
    expect(check(contract(true, cases)).failures).toHaveLength(2)
  })

  test("says nothing of a component that is not built", () => {
    expect(check(contract("Not built yet.", [{ it: "is announced" }]))).toEqual({ failures: [], notes: [] })
  })
})
