import { afterEach, describe, expect, test } from "bun:test"

import { pathWithout, removeSandboxes, runCheckWith, sandbox } from "./sandbox"

afterEach(removeSandboxes)

/** Every check of the web, and the one of the flutter part that looks for the tool itself. */
const CHECKS = [
  "20-web-versions.ts",
  "21-web-format.ts",
  "22-web-types.ts",
  "23-web-tests.ts",
  "24-web-browser.ts",
  "30-flutter-versions.ts",
]

const place = () =>
  sandbox({
    checks: CHECKS,
    files: [
      "web/svelte/src/behavior/accent.ts",
      "web/gallery/playwright.config.ts",
      "web/gallery/package.json",
    ],
    git: true,
  })

describe("a machine without Flutter", () => {
  test("bun run check fails and names Flutter", () => {
    const ran = runCheckWith(place(), pathWithout("flutter"))
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("Flutter")
    expect(ran.text).toContain("PATH")
  }, 600_000)

  test("bun run check web passes on the same machine", () => {
    const ran = runCheckWith(place(), pathWithout("flutter"), "web")
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    expect(ran.text).toContain("no failure")
    expect(ran.text).not.toContain("Flutter")
  }, 600_000)
})
