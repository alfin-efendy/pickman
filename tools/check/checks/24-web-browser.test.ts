import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, sandbox } from "../sandbox"

afterEach(removeSandboxes)

const passing = [
  'import { expect, test } from "@playwright/test"',
  "",
  'test("the page says pickman", async ({ page }) => {',
  '  await page.setContent("<title>pickman</title><p>pickman</p>")',
  '  await expect(page).toHaveTitle("pickman")',
  "})",
  "",
].join("\n")

const failing = [
  'import { expect, test } from "@playwright/test"',
  "",
  'test("the page says something else", async ({ page }) => {',
  '  await page.setContent("<title>pickman</title><p>pickman</p>")',
  '  await expect(page).toHaveTitle("nothing")',
  "})",
  "",
].join("\n")

const place = (write: Record<string, string> = {}) =>
  sandbox({
    checks: ["24-web-browser.ts"],
    files: ["web/gallery/playwright.config.ts", "web/gallery/package.json"],
    write,
    git: true,
  })

describe("the check for the browser tests of the web gallery", () => {
  test("a gallery with no browser test yet is a note, not a failure", () => {
    const ran = runCheck(place(), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).toContain("note")
  }, 300_000)

  test("passes while every browser test passes, and finds a new one by itself", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": passing }), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
  }, 300_000)

  test("a failing browser test fails the check and names the test", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": failing }), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("the page says something else")
  }, 300_000)
})
