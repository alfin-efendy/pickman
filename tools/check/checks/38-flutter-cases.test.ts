import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, sandbox } from "../sandbox"
import type { Versions } from "../types"
import { run } from "./38-flutter-cases"

afterEach(removeSandboxes)

type Case = { name: string; result: string; reason?: string }

const contract = (flutter: true | string, cases: { it: string; only?: string[] }[]) =>
  JSON.stringify({ name: "Spinner", platforms: { web: true, flutter, egui: true }, cases })

/** What the check says of a contract and of what the runner wrote. */
const check = (contract: string, cases?: Case[]) =>
  run({
    root: sandbox({
      write: {
        "design/components/spinner.json": contract,
        ...(cases && {
          "build/cases/flutter/spinner.json": JSON.stringify({
            component: "spinner",
            platform: "flutter",
            cases,
          }),
        }),
      },
      modules: false,
    }),
    versions: {} as Versions,
  })

describe("the check for the cases in Flutter", () => {
  test("names each case with its component, and says why one was left out", () => {
    const cases = [{ it: "is announced" }, { it: "opens on hover", only: ["web", "egui"] }]
    expect(
      check(contract(true, cases), [
        { name: "is announced", result: "passed" },
        { name: "opens on hover", result: "left out", reason: "only on web and egui" },
      ]),
    ).toEqual({
      failures: [],
      notes: ["Spinner: passed, is announced", "Spinner: left out, opens on hover (only on web and egui)"],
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
          reason: 'Spinner "is announced" failed in Flutter: access: name: expected "Loading", found nothing',
        },
      ],
      notes: [],
    })
  })

  test("fails for a case that did not run", () => {
    const cases = [{ it: "is announced" }, { it: "turns" }]
    const place = "design/components/spinner.json"
    expect(check(contract(true, cases), [{ name: "is announced", result: "passed" }]).failures).toEqual([
      { place, reason: 'Spinner "turns" did not run in Flutter' },
    ])
    expect(check(contract(true, cases)).failures).toEqual([
      { place, reason: 'Spinner "is announced" did not run in Flutter' },
      { place, reason: 'Spinner "turns" did not run in Flutter' },
    ])
  })

  test("says nothing of a component that is not built", () => {
    expect(check(contract("Not built yet.", [{ it: "is announced" }]))).toEqual({
      failures: [],
      notes: [],
    })
  })
})
