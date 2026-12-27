// `test` for a browser test that needs a component of the kit in a page of its own, on the clock of a
// case: `run` takes one case, and `open` gives the page before any step.

import { join } from "node:path"

import { test as base, type Page } from "@playwright/test"

import { componentNamed } from "../../../../tools/contracts/names"
import { readContracts } from "../../../../tools/contracts/read"
import { isBuilt, type Case, type Contract } from "../../../../tools/contracts/types"
import { bundle, type Bundle } from "./bundle"
import type { Scene } from "./page"
import { runCase, withStage } from "./runner"

/** The page with every component of the kit, built with one of the two Sveltes. */
export const kitBundle = (which?: "newest" | "oldest") => bundle("tests/runner/kit.ts", which)

/** Every contract that is built for the web. */
export const contracts: Contract[] = readContracts(
  // The reader finds the folder by itself only when Bun runs it.
  join(import.meta.dirname, "..", "..", "..", "..", "design"),
).filter((contract) => isBuilt(contract, "web"))

export const fileOf = (contract: Contract) => componentNamed(contract.name)!.file

type Around = Partial<Omit<Case, "it" | "do" | "expect">> & Pick<Scene, "theme">

type OfTheKit = {
  /** Runs a case on a component, by its name in the contract. Gives its faults. */
  run: (name: string, one: Partial<Omit<Case, "it">>, theme?: Scene["theme"]) => Promise<string[]>
  /** Gives the page of a component to `use`, where `stage` lets time go on. */
  open: <Result>(name: string, around: Around, use: (page: Page) => Promise<Result>) => Promise<Result>
}

export const test = base.extend<OfTheKit, { kit: Bundle }>({
  kit: [async ({ playwright: _ }, use) => await use(await kitBundle()), { scope: "worker" }],
  run: async ({ browser, kit }, use) =>
    await use((name, one, theme) =>
      runCase(browser, askFor(name, kit, theme), { it: "is tried", do: [], expect: {}, ...one }),
    ),
  open: async ({ browser, kit }, use) =>
    await use((name, { theme, ...around }, take) =>
      withStage(browser, askFor(name, kit, theme), around, (page, wrong) => {
        if (wrong !== undefined) throw new Error(wrong)
        return take(page)
      }),
    ),
})

function askFor(name: string, bundle: Bundle, theme: Scene["theme"]) {
  const contract = contracts.find((one) => one.name === name)
  if (!contract) throw new Error(`${name} is not built for the web`)
  return { bundle, contract, component: fileOf(contract), ...(theme && { theme }) }
}

export { expect } from "@playwright/test"
