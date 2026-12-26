// The browser tests of the web gallery. `bun run check web` starts them with Bun as the runtime.
// The pages themselves, the pictures and the sweeps come with tickets 09, 16 and 19; until then
// the folder `tests/` does not stand, and the check says so under its part rather than failing.

import { defineConfig } from "@playwright/test"

export default defineConfig({
  testDir: "tests",
  // The check is the only place these run, so a failure never waits for a person.
  forbidOnly: true,
  retries: 0,
  reporter: [["line"]],
  use: {
    // Every picture of the kit is made at this size, on the device pixel ratio of the runner.
    viewport: { width: 1280, height: 800 },
    trace: "off",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
})
