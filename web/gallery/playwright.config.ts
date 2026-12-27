// The browser tests of the web gallery. `bun run check web` starts them with Bun as the runtime.
// The cases of the contracts and the sweeps over the pages come with tickets 16 and 19.

import { defineConfig } from "@playwright/test"

/** The tests that run in the three browsers. */
const IN_EACH = ["theme.spec.ts", "runner/steps.spec.ts"]

export default defineConfig({
  // This folder is Playwright's alone: bunfig.toml keeps Bun's own runner out of it. A browser test
  // is called *.spec.ts; the other names that Bun takes for a test count here too, so that no test
  // of this folder is left to neither runner.
  testDir: "tests",
  testMatch: /[._](test|spec)\.[cm]?[jt]sx?$/i,
  // The check is the only place these run, so a failure never waits for a person.
  forbidOnly: true,
  retries: 0,
  reporter: [["line"]],
  use: {
    // Every picture of the kit is made at this size, on the device pixel ratio of the runner.
    viewport: { width: 1280, height: 800 },
    trace: "off",
  },
  // The theme leans on what each engine says about its transitions, so it is tried in all three, and
  // so are the steps of a case. The cases themselves run in Chromium, the only one that hands out its
  // tree for screen readers.
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" }, testMatch: IN_EACH },
    { name: "webkit", use: { browserName: "webkit" }, testMatch: IN_EACH },
  ],
})
