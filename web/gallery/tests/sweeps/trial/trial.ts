// A page of the tests alone, with an example that breaks one rule, and the way in which a test hands it
// to a sweep.

import { test as base } from "@playwright/test"

import type { Contract, Example } from "../../../../../tools/contracts/types"
import { bundle } from "../../runner/bundle"
import type { Exhibit } from "../alone"
import { onServer } from "../on-server"
import type { Render } from "../render"

const contract: Contract = {
  name: "Trial",
  use: "Shows what the sweeps find.",
  platforms: { web: true, flutter: "Of the web alone.", egui: "Of the web alone." },
  options: {
    html: { type: "string" },
    start: { type: "string" },
    checked: { type: "boolean" },
    open: { type: "boolean", default: false, event: "onOpenChange" },
    opens: { type: "string" },
    nothing: { type: "boolean" },
  },
  parts: { control: {}, panel: {}, row: {} },
  access: { role: "none" },
  cases: [],
}

type Trial = Omit<Example, "name" | "with" | "only"> & {
  /** What a server renders of it. */
  html?: string
  /**
   * What it does once JavaScript runs. It runs in the page and reaches nothing outside itself. What it
   * gives back is called when the example goes.
   */
  start?: (root: HTMLElement) => unknown
  /** What it does each time that `open` is set, with its panel. What it gives back is called when that goes. */
  opens?: (panel: HTMLElement) => unknown
  /** It takes `open` and shows nothing for it. */
  nothing?: boolean
  isByHand?: boolean
}

export type TrialPage = (trial: Trial) => Exhibit

export const test = base.extend<object, { trial: TrialPage; render: Render }>({
  render: [
    async ({ playwright: _ }, use) =>
      await use((await onServer<typeof import("./server")>("tests/sweeps/trial/server.ts")).render),
    { scope: "worker" },
  ],
  trial: [
    async ({ playwright: _ }, use) => {
      const asked = { bundle: await bundle("tests/sweeps/trial/page.ts"), contract, component: "trial" }
      await use(({ html, start, opens, nothing, isByHand = false, ...example }) => ({
        page: "trial",
        example: {
          name: "one",
          ...example,
          with: {
            ...(html !== undefined && { html }),
            ...(start && { start: String(start) }),
            ...(opens && { opens: String(opens) }),
            ...(nothing && { nothing }),
          },
        },
        asked,
        isByHand,
      }))
    },
    { scope: "worker" },
  ],
})

export { expect } from "@playwright/test"
