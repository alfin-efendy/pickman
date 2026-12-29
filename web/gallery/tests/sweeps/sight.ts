// Puts what the sweeps ask into a page, where it stands as `sight`.

import type { Page } from "@playwright/test"

import { bundle } from "../runner/bundle"

let code: Promise<string> | undefined

export async function lookInto(page: Page): Promise<void> {
  code ??= bundle("tests/sweeps/in-page.ts").then(({ files, script }) => String(files.get(script)))
  await page.evaluate(`(() => { ${await code} })()`)
}
