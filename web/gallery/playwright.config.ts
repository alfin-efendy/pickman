// The browser tests of the web gallery. `bun run check web` starts them with Bun as the runtime.
// cases.spec.ts runs the cases of the contracts, and sweeps.spec.ts goes over every page of the gallery.

import { defineConfig } from "@playwright/test"

/** The tests that run in the three browsers. */
const IN_EACH = [
  "announce.spec.ts",
  "theme.spec.ts",
  "contents.spec.ts",
  "controls.spec.ts",
  "choices.spec.ts",
  "field.spec.ts",
  "focus.spec.ts",
  "group-presses.spec.ts",
  "groups.spec.ts",
  "input-group.spec.ts",
  "label.spec.ts",
  "panels-and-fields.spec.ts",
  "panel-room.spec.ts",
  "panels.spec.ts",
  "popover.spec.ts",
  "reset.spec.ts",
  "row.spec.ts",
  "scroll-bars.spec.ts",
  "held-press.spec.ts",
  "moved.spec.ts",
  "text-fields.spec.ts",
  "runner/steps.spec.ts",
]

export default defineConfig({
  // This folder is Playwright's alone: bunfig.toml keeps Bun's own runner out of it. A browser test
  // is called *.spec.ts; the other names that Bun takes for a test count here too, so that no test
  // of this folder is left to neither runner.
  testDir: "tests",
  testMatch: /[._](test|spec)\.[cm]?[jt]sx?$/i,
  // The check is the only place these run, so a failure never waits for a person.
  forbidOnly: true,
  retries: 0,
  // Several tests start one or two galleries. That takes up to 20 s, and far longer while other builds
  // keep the machine busy.
  timeout: 120_000,
  reporter: [["line"]],
  use: {
    // For a page that a test opens itself. A case and a picture have 1200 by 800, or a window of their own.
    viewport: { width: 1280, height: 800 },
    trace: "off",
  },
  // The theme leans on what each engine says about its transitions, so it is tried in all three. So are
  // the steps of a case, and the controls: each engine has its own way with the focus and with scrolling. The cases themselves run in Chromium, the only one that hands out its
  // tree for screen readers.
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "firefox", use: { browserName: "firefox" }, testMatch: IN_EACH },
    { name: "webkit", use: { browserName: "webkit" }, testMatch: IN_EACH },
  ],
})
