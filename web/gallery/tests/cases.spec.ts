// Every case of every contract that is built for the web, straight from its file in design/components/,
// with the oldest and with the newest Svelte that the package allows. Each component is one test, so
// that `bun run playwright test cases --grep Button` runs the cases of Button and no others.

import { test as base, expect } from "@playwright/test"

import type { Bundle } from "./runner/bundle"
import { contracts, fileOf, kitBundle } from "./runner/kit-test"
import { clearRecord, writeRecord, type Run } from "./runner/record"
import { runCase } from "./runner/runner"

const test = base.extend<object, { kits: Bundle[] }>({
  kits: [
    async ({ playwright: _ }, use) =>
      await use(await Promise.all([kitBundle("oldest"), kitBundle("newest")])),
    { scope: "worker" },
  ],
})

test.describe.configure({ mode: "parallel" })

for (const contract of contracts) {
  test(contract.name, async ({ browser, kits }) => {
    const file = fileOf(contract)
    const cases = contract.cases.filter(({ only }) => only?.includes("web") ?? true)
    test.setTimeout(30_000 + cases.length * kits.length * 5_000)
    clearRecord(
      file,
      kits.map(({ svelte }) => svelte),
    )

    const runs: Run[] = []
    for (const bundle of kits) {
      const faults = new Map<string, string[]>()
      for (const one of cases)
        await test.step(`${one.it}, with Svelte ${bundle.svelte}`, async () => {
          faults.set(one.it, await runCase(browser, { bundle, contract, component: file }, one))
        })
      runs.push({ svelte: bundle.svelte, faults })
    }

    writeRecord(file, contract.cases, runs)
    const failed = runs.flatMap(({ svelte, faults }) =>
      [...faults].flatMap(([name, found]) =>
        found.map((fault) => `${name}, with Svelte ${svelte}: ${fault}`),
      ),
    )
    expect(failed, `the cases of ${contract.name} that fail`).toEqual([])
  })
}
