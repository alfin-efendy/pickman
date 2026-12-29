import { afterEach, describe, expect, test } from "bun:test"

import { removeSandboxes, runIn, sandbox } from "./sandbox"
import { SLOW } from "./slow"

afterEach(removeSandboxes)

/** A copy with one failing test that needs a tool, and what `bun test` says of it. */
const ran = (tool: string) => {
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
  return runIn(place, ["bun", "test", "tools/trial"])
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
