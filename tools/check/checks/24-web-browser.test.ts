import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runCheck, runIn, said, sandbox } from "../sandbox"
import { fromPlaywright } from "./24-web-browser"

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
  '  expect(await page.title()).toBe("nothing")',
  "})",
  "",
].join("\n")

/** A test of Bun's own runner, for the copies where both runners meet. */
const ofBun = [
  'import { expect, test } from "bun:test"',
  "",
  'test("one is one", () => expect(1).toBe(1))',
  "",
].join("\n")

const settings = ["web/gallery/playwright.config.ts", "web/gallery/package.json"]

const place = (write: Record<string, string> = {}, checks = ["24-web-browser.ts"], files = settings) =>
  sandbox({ checks, files, write, git: true })

/** Both runners of the web, as `bun run check web` starts them one after the other. */
const BOTH = ["23-web-tests.ts", "24-web-browser.ts"]

describe("the check for the browser tests of the web gallery", () => {
  test("a gallery with no browser test yet is a note, not a failure", () => {
    const ran = runCheck(place(), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).toContain("note")
  }, 300_000)

  test("passes while every browser test passes, and finds a new one by itself", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": passing }), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).not.toContain("no browser test yet")
  }, 300_000)

  test("a failing browser test fails the check and names the test, its file and its line", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": failing }), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain(
      'web/gallery/tests/trial.spec.ts:3:1: the browser test "the page says something else"',
    )
    expect(ran.text).toContain("1 failure in")
  }, 300_000)

  test("a test beside settings that are gone fails the check: no runner would start it", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.spec.ts": passing }, undefined, []), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("playwright.config.ts")
  }, 300_000)

  test("a folder whose files Playwright takes for no test fails the check", () => {
    const ran = runCheck(place({ "web/gallery/tests/trial.ts": passing }), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("No tests found")
  }, 300_000)
})

describe("the two runners of the web, side by side", () => {
  const write = { "web/svelte/src/behavior/trial.test.ts": ofBun }

  test("one passing browser test is green in the check and in `bun test tools web`", () => {
    const where = place({ ...write, "web/gallery/tests/trial.spec.ts": passing }, BOTH)
    const checked = runCheck(where, "web")
    expect({ code: checked.code, text: checked.text }).toMatchObject({ code: 0 })
    const tested = runIn(where, ["bun", "test", "tools", "web"])
    expect({ code: tested.code, text: tested.text }).toMatchObject({ code: 0 })
  }, 300_000)

  test("one failing browser test is the only failure, and it is named", () => {
    const ran = runCheck(place({ ...write, "web/gallery/tests/trial.spec.ts": failing }, BOTH), "web")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain('the browser test "the page says something else"')
    expect(ran.text).toContain("1 failure in")
  }, 300_000)

  test("every name Bun takes for a test is collected by exactly one of them, in any folder", () => {
    const names = [
      ".test.ts",
      ".spec.ts",
      "_test.ts",
      "_spec.ts",
      ".test.tsx",
      ".spec.js",
      ".test.mjs",
      ".spec.mts",
    ]
    const folders = [
      "web/gallery/tests",
      "web/gallery/tests/deep",
      "web/gallery/src",
      "web/svelte/src",
      "tools/trial",
    ]
    const files: Record<string, string> = {}
    const wanted: string[] = []
    for (const folder of folders) {
      for (const name of names) {
        const title = `${folder} ${name}`
        const from = folder.startsWith("web/gallery/tests") ? "@playwright/test" : "bun:test"
        files[`${folder}/trial${name}`] = [
          `import { expect, test } from "${from}"`,
          `test("${title}", () => expect(1).toBe(2))`,
          "",
        ].join("\n")
        wanted.push(title)
      }
    }
    const ran = runCheck(place(files, BOTH), "web")
    const times = (title: string) => ran.text.split("\n").filter((line) => line.includes(`"${title}"`)).length
    // The whole output first, so that a checkout without Playwright says that it is not installed.
    expect(ran.text).toContain(`${wanted.length} failures in`)
    expect(wanted.filter((title) => times(title) !== 1)).toEqual([])
  }, 300_000)
})

describe("what Playwright writes of a failing test", () => {
  const named = (line: string) =>
    fromPlaywright(
      said(1, `\nRunning 1 test using 1 worker\n\n  1) ${line} ────────\n\n    Error: no\n\n  1 failed\n`),
    )

  test("is read as Linux writes it, with the name of the browser in front", () => {
    expect(named("[chromium] › tests/cases/button.spec.ts:12:3 › Button › is pressed")).toEqual([
      {
        place: "web/gallery/tests/cases/button.spec.ts:12:3",
        reason: 'the browser test "Button › is pressed" fails in chromium: Error: no',
      },
    ])
  })

  test("is read as Windows writes it, also with a space in the path", () => {
    expect(named("[firefox] › tests\\two words\\button.spec.ts:12:3 › Button")).toEqual([
      {
        place: "web/gallery/tests/two words/button.spec.ts:12:3",
        reason: 'the browser test "Button" fails in firefox: Error: no',
      },
    ])
  })

  test("is read without the name of a browser too", () => {
    expect(named("tests/button.spec.ts:12:3 › Button")).toEqual([
      {
        place: "web/gallery/tests/button.spec.ts:12:3",
        reason: 'the browser test "Button" fails: Error: no',
      },
    ])
  })

  test("says why each test fails, without the code and the stack", () => {
    const text = [
      "  1) [chromium] › tests/gallery.spec.ts:174:1 › two galleries ─────",
      "",
      "    Test timeout of 30000ms exceeded.",
      "",
      "    Error: apiRequestContext.get: Request context disposed.",
      "",
      "      176 |   try {",
      "    > 178 |     expect(await status()).toBe(200)",
      "          |            ^",
      "        at web/gallery/tests/gallery.spec.ts:178:59",
      "",
      "  2) [chromium] › tests/a.spec.ts:3:1 › every folder ─────",
      "",
      "    Test timeout of 30000ms exceeded.",
      "",
      "    Error Context: test-results/every-folder/error-context.md",
      "",
      "  2 failed",
      "",
    ].join("\n")
    const late = "fails in chromium: Test timeout of 30000ms exceeded."
    expect(fromPlaywright(said(1, text)).map(({ reason }) => reason)).toEqual([
      `the browser test "two galleries" ${late} / Error: apiRequestContext.get: Request context disposed.`,
      `the browser test "every folder" ${late}`,
    ])
  })

  test("an error outside every test is listed beside the failures", () => {
    const text = [
      "  1) [chromium] › tests/button.spec.ts:12:3 › Button ─────",
      "",
      "Error: the worker went away",
      "",
      "  1 error was not a part of any test, see above for details",
      "  1 failed",
      "",
    ].join("\n")
    const failures = fromPlaywright(said(1, text))
    expect(failures.map((failure) => failure.place)).toEqual([
      "web/gallery/tests/button.spec.ts:12:3",
      "web/gallery",
    ])
    expect(failures[1]?.reason).toContain("the worker went away")
  })
})
