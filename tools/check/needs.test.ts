import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"

import { removeSandboxes, ROOT, runIn, sandbox } from "./sandbox"
import { SLOW } from "./slow"
import { readVersions } from "./versions"

afterEach(removeSandboxes)

/** A copy with one failing test that needs a tool, and what `bun test` says of it. */
const ran = (tool: string, env?: Record<string, string>) => {
  const place = sandbox({
    checks: [],
    write: {
      "tools/trial/trial.test.ts": [
        'import { expect } from "bun:test"',
        'import { testNeeding } from "../check/needs"',
        "",
        `testNeeding("${tool}")("one is two", () => {`,
        "  expect(1).toBe(2)",
        "})",
        "",
      ].join("\n"),
    },
  })
  return runIn(
    place,
    ["bun", "test", "tools/trial"],
    env && { ...(process.env as Record<string, string>), ...env },
  )
}

describe("a test that needs a tool", () => {
  test(
    "shows as skipped where the tool is missing, and its name says which tool that is",
    () => {
      const said = ran("a-tool-nobody-has")
      expect({ code: said.code, text: said.text }).toMatchObject({ code: 0 })
      expect(said.text).toContain("(skip) one is two (a-tool-nobody-has is not on the PATH)")
      expect(said.text).toMatch(/\b1 skip\b/)
      expect(said.text).toMatch(/\b0 pass\b/)
    },
    SLOW,
  )

  // A tool of the gates stands in the folder that `bun tools/quality/install.ts` fills, not on the PATH.
  test(
    "asks for a tool of the gates where it is installed",
    () => {
      const tools = mkdtempSync(join(tmpdir(), "pickman-needs-"))
      try {
        const without = ran("jscpd", { PICKMAN: tools })
        expect(without.text).toContain("(skip) one is two (jscpd is not installed)")

        const { version } = readVersions(ROOT).tools["jscpd"]!
        mkdirSync(join(tools, `jscpd-${version}`))
        writeFileSync(
          join(tools, `jscpd-${version}`, process.platform === "win32" ? "jscpd.exe" : "jscpd"),
          "",
        )
        expect(ran("jscpd", { PICKMAN: tools }).text).toContain("(fail) one is two")
      } finally {
        rmSync(tools, { recursive: true, force: true })
      }
    },
    SLOW,
  )

  test(
    "does not take a tool of the gates from the PATH, where no gate looks",
    () => {
      const tools = mkdtempSync(join(tmpdir(), "pickman-needs-"))
      try {
        const name = process.platform === "win32" ? "jscpd.exe" : "jscpd"
        writeFileSync(join(tools, name), "", { mode: 0o755 })
        const path = `${tools}${delimiter}${process.env["PATH"]}`
        expect(ran("jscpd", { PICKMAN: tools, PATH: path }).text).toContain("(jscpd is not installed)")
      } finally {
        rmSync(tools, { recursive: true, force: true })
      }
    },
    SLOW,
  )

  test(
    "runs where the tool stands",
    () => {
      const said = ran("git")
      expect(said.code).toBe(1)
      expect(said.text).toContain("(fail) one is two")
    },
    SLOW,
  )
})
