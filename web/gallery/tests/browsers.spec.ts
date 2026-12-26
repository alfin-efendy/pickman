// The three browsers of Playwright start on this machine, in the revisions of versions.json.
// Which browser runs which test of the gallery is settled by the projects of playwright.config.ts;
// this file asks for each browser by itself, so that it holds whatever those projects are.

import { expect, test } from "@playwright/test"

for (const name of ["chromium", "firefox", "webkit"] as const) {
  test(`${name} opens an empty page`, async ({ playwright }) => {
    const browser = await playwright[name].launch()
    try {
      const page = await browser.newPage()
      await page.goto("about:blank")
      expect(await page.evaluate(() => document.body.childElementCount)).toBe(0)
    } finally {
      await browser.close()
    }
  })
}
