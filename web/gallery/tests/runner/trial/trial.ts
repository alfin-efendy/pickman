// A contract of the tests alone, and the way in which a test runs a case of it.

import { test as base } from "@playwright/test"

import type { Case, Contract, Expectation, Step } from "../../../../../tools/contracts/types"
import { bundle, type Bundle } from "../bundle"
import { runCase } from "../runner"
import type { Handle } from "./trial.svelte"

export const contract: Contract = {
  name: "Trial",
  use: "Shows what the runner finds.",
  platforms: { web: true, flutter: "Of the web alone.", egui: "Of the web alone." },
  options: {
    checked: { type: "boolean", default: false, event: "onCheckedChange" },
    text: { type: "string", default: "", event: "onTextChange" },
    label: { type: "string" },
  },
  events: { onPress: "A press.", onKey: "A key." },
  parts: { control: {}, panel: {}, row: {}, scrim: {}, card: {} },
  access: { role: "button", parts: { row: { role: "button", name: "label" } } },
  cases: [],
}

/**
 * What the component does: its HTML, or a function that gets its element. The function runs in the page
 * and reaches nothing outside itself. What it gives back is called when the component goes.
 */
export type Build = string | ((root: HTMLElement, trial: Handle) => unknown)

type More = Partial<Omit<Case, "expect" | "do">> & { do?: Step[]; field?: Build }

/** Runs one case on a component that does this. Gives its faults. */
export type Run = (build: Build, expect: Expectation, more?: More) => Promise<string[]>

export const test = base.extend<{ run: Run }, { trial: Bundle }>({
  trial: [
    async ({ playwright: _ }, use) => await use(await bundle("tests/runner/trial/page.ts")),
    { scope: "worker" },
  ],
  run: async ({ browser, trial }, use) =>
    await use((build, expect, { field, ...more } = {}) =>
      runCase(
        browser,
        { bundle: trial, contract, component: "trial" },
        {
          it: "is a trial",
          do: [],
          ...more,
          ...(field !== undefined && { fixture: "with-field" }),
          with: { build: String(build), ...(field !== undefined && { field: String(field) }), ...more.with },
          expect,
        },
      ),
    ),
})

export { expect } from "@playwright/test"
