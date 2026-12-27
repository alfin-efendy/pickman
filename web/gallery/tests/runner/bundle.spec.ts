// The pages of the runner are built and run with either Svelte of versions.json.

import { join } from "node:path"

import { readVersions } from "../../../../tools/check/versions"
import { openBundle } from "./bundle"
import { expect, kitBundle, test } from "./kit-test"
import type { Stage } from "./page"

declare const stage: Stage

const { svelte } = readVersions(join(import.meta.dirname, "..", "..", "..", ".."))

for (const which of ["oldest", "newest"] as const)
  test(`the ${which} Svelte compiles the page of the cases, and the page runs on it`, async ({ context }) => {
    const bundle = await kitBundle(which)
    expect(bundle.svelte).toBe(svelte[which])
    const page = await openBundle(context, bundle)
    expect(await page.evaluate(() => stage.version)).toBe(svelte[which])
    // Neither of the two is in the page of the other.
    const scripts = [...bundle.files.values()].filter((file) => typeof file === "string")
    expect(new Set(scripts.join("").match(/svelte@[0-9.]+/g))).toEqual(new Set([`svelte@${svelte[which]}`]))
  })
