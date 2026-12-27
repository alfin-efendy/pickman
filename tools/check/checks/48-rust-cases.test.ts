import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, sandbox } from "../sandbox"
import type { Versions } from "../types"
import { run } from "./48-rust-cases"

afterEach(removeSandboxes)

type Case = { name: string; result: string; reason?: string }

const contract = (egui: true | string, cases: { it: string; only?: string[] }[]) =>
  JSON.stringify({ name: "Spinner", platforms: { web: true, flutter: true, egui }, cases })

/** What the check says of a contract and of what the runner wrote. */
const check = (contract: string, cases?: Case[]) =>
  run({
    root: sandbox({
      write: {
        "design/components/spinner.json": contract,
        ...(cases && {
          "build/cases/egui/spinner.json": JSON.stringify({ component: "spinner", platform: "egui", cases }),
        }),
      },
      modules: false,
    }),
    versions: {} as Versions,
  })

describe("the check for the cases in egui", () => {
  test("names each case with its component, and says why one was left out", () => {
    const cases = [{ it: "is announced" }, { it: "opens a page", only: ["web"] }]
    expect(
      check(contract(true, cases), [
        { name: "is announced", result: "passed" },
        { name: "opens a page", result: "left out", reason: "only on web" },
      ]),
    ).toEqual({
      failures: [],
      notes: ["Spinner: passed, is announced", "Spinner: left out, opens a page (only on web)"],
    })
  })

  test("fails for a failed case, with what the runner said", () => {
    expect(
      check(contract(true, [{ it: "is announced" }]), [
        { name: "is announced", result: "failed", reason: 'access: name: expected "Loading", found nothing' },
      ]),
    ).toEqual({
      failures: [
        {
          place: "design/components/spinner.json",
          reason: 'Spinner "is announced" failed in egui: access: name: expected "Loading", found nothing',
        },
      ],
      notes: [],
    })
  })

  test("fails for a case that did not run", () => {
    const cases = [{ it: "is announced" }, { it: "turns" }]
    const missing = (name: string) => ({
      place: "design/components/spinner.json",
      reason: `Spinner "${name}" did not run in egui`,
    })
    expect(check(contract(true, cases), [{ name: "is announced", result: "passed" }]).failures).toEqual([
      missing("turns"),
    ])
    expect(check(contract(true, cases)).failures).toEqual([missing("is announced"), missing("turns")])
  })

  test("says nothing of a component that is not built", () => {
    expect(check(contract("Not built yet.", [{ it: "is announced" }]))).toEqual({ failures: [], notes: [] })
  })
})
