import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { expect, test } from "@playwright/test"

import type { Case } from "../../../../tools/contracts/types"
import { clearRecord, recordOf, writeRecord } from "./record"

const one = (it: string, more: Partial<Case> = {}): Case => ({
  it,
  do: [],
  expect: { moving: false },
  ...more,
})

const run = (svelte: string, faults: { [name: string]: string[] }) => ({
  svelte,
  faults: new Map(Object.entries(faults)),
})

test("a case has passed when it passed with every Svelte, and else says with which it did not", () => {
  const cases = [one("opens"), one("closes"), one("turns"), one("hovers", { only: ["flutter", "egui"] })]
  const runs = [
    run("5.46.4", { opens: [], closes: ["focus: expected card"], turns: ["events: none", "focus: lost"] }),
    run("5.63.0", { opens: [], closes: [], turns: ["events: none", "focus: lost"] }),
  ]
  expect(recordOf(cases, runs)).toEqual([
    { name: "opens", result: "passed" },
    { name: "closes", result: "failed", reason: "with Svelte 5.46.4: focus: expected card" },
    { name: "turns", result: "failed", reason: "events: none; focus: lost" },
    { name: "hovers", result: "left out", reason: "only on flutter and egui" },
  ])
})

test("the record of a component stands in a file for all, and in one for each Svelte", () => {
  const folder = mkdtempSync(join(tmpdir(), "pickman-cases-"))
  const read = (...path: string[]) => JSON.parse(readFileSync(join(folder, ...path), "utf8")) as unknown
  try {
    const runs = [run("5.46.4", { opens: ["focus: lost"] }), run("5.63.0", { opens: [] })]
    writeRecord("dropdown-menu", [one("opens")], runs, folder)
    const about = { component: "dropdown-menu", platform: "web" }
    expect(read("dropdown-menu.json")).toEqual({
      ...about,
      cases: [{ name: "opens", result: "failed", reason: "with Svelte 5.46.4: focus: lost" }],
    })
    expect(read("svelte-5.63.0", "dropdown-menu.json")).toEqual({
      ...about,
      cases: [{ name: "opens", result: "passed" }],
    })
    // What an earlier run wrote never stands for one that has not come to its end.
    clearRecord("dropdown-menu", ["5.46.4", "5.63.0"], folder)
    expect(existsSync(join(folder, "dropdown-menu.json"))).toBe(false)
    expect(existsSync(join(folder, "svelte-5.63.0", "dropdown-menu.json"))).toBe(false)
  } finally {
    rmSync(folder, { recursive: true, force: true })
  }
})
