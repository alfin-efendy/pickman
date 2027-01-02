import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, join } from "node:path"

import { removeSandboxes, ROOT, runIn, sandbox } from "./sandbox"
import { SLOW } from "./slow"
import { readVersions } from "./versions"

afterEach(removeSandboxes)

/** The environment of this run, where every tool is asked for only when a test says so. */
const environment = (given: Record<string, string> = {}): Record<string, string> => {
  const own = { ...(process.env as Record<string, string>) }
  delete own["PICKMAN_EVERY_TOOL"]
  return { ...own, ...given }
}

const EVERY = { PICKMAN_EVERY_TOOL: "1" }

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
  return runIn(place, ["bun", "test", "tools/trial"], environment(env))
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

describe("with PICKMAN_EVERY_TOOL=1", () => {
  test(
    "a test fails where its tool is missing, and its message names the tool",
    () => {
      const said = ran("a-tool-nobody-has", EVERY)
      expect({ code: said.code, text: said.text }).toMatchObject({ code: 1 })
      expect(said.text).toContain("a-tool-nobody-has is not on the PATH")
      expect(said.text).toContain("(fail) one is two")
      expect(said.text).toMatch(/\b0 skip\b|\b1 fail\b/)
    },
    SLOW,
  )

  test(
    "a tool of the gates that is not installed fails it too",
    () => {
      const tools = mkdtempSync(join(tmpdir(), "pickman-needs-"))
      try {
        const said = ran("jscpd", { ...EVERY, PICKMAN: tools })
        expect(said.text).toContain("jscpd is not installed")
        expect(said.text).toContain("(fail) one is two")
      } finally {
        rmSync(tools, { recursive: true, force: true })
      }
    },
    SLOW,
  )

  // A test for another system or another browser asks Bun to skip it, not this file. So does one that
  // needs the distribution of Windows.
  test(
    "a test for another system is still skipped",
    () => {
      const trial = [
        'import { describe, test } from "bun:test"',
        'test.skip("another browser", () => {})',
        'test.skipIf(true)("another system", () => {})',
        'describe.skipIf(true)("a distribution", () => test("draws", () => {}))',
        "",
      ].join("\n")
      const place = sandbox({ checks: [], write: { "tools/trial/trial.test.ts": trial } })
      const said = runIn(place, ["bun", "test", "tools/trial"], environment(EVERY))
      expect({ code: said.code, text: said.text }).toMatchObject({ code: 0 })
      expect(said.text).toMatch(/\b3 skip\b/)
    },
    SLOW,
  )

  test(
    "a value other than 1 changes nothing",
    () => {
      for (const value of ["", "0", "true", "11"]) {
        const said = ran("a-tool-nobody-has", { PICKMAN_EVERY_TOOL: value })
        expect({ value, code: said.code }).toEqual({ value, code: 0 })
        expect(said.text).toContain("(skip) one is two (a-tool-nobody-has is not on the PATH)")
      }
    },
    SLOW,
  )
})

describe("the test that needs @google/design.md, in a copy without it", () => {
  const FILE = "tools/repository/design-md.test.ts"
  const lint = (env?: Record<string, string>) => {
    const write = { [FILE]: readFileSync(join(ROOT, FILE), "utf8") }
    const place = sandbox({ checks: [], modules: false, write })
    return runIn(place, ["bun", "test", FILE, "-t", "the lint"], environment(env))
  }

  test(
    "shows as skipped, under a name that says which package is missing",
    () => {
      const said = lint()
      expect({ code: said.code, text: said.text }).toMatchObject({ code: 0 })
      expect(said.text).toContain("the lint finds no error in it (@google/design.md is not installed)")
      expect(said.text).toMatch(/\b0 fail\b/)
    },
    SLOW,
  )

  test(
    "fails with PICKMAN_EVERY_TOOL=1, and names the package",
    () => {
      const said = lint(EVERY)
      expect({ code: said.code, text: said.text }).toMatchObject({ code: 1 })
      expect(said.text).toContain("@google/design.md is not installed")
      expect(said.text).toContain("(fail) DESIGN.md > the lint finds no error in it")
    },
    SLOW,
  )
})
