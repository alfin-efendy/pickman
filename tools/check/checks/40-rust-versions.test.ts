import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { onPath, pathWithout, removeSandboxes, runCheck, runCheckWith, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const place = () => sandbox({ checks: ["40-rust-versions.ts"] })

function says(where: string, version: string): void {
  const file = join(where, "versions.json")
  const versions = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
  versions["rust"] = version
  writeFileSync(file, `${JSON.stringify(versions, null, 2)}\n`)
}

describe("the check for the version of Rust", () => {
  test(
    "passes with the cargo and the rustc that versions.json asks for",
    () => {
      const ran = runCheck(place(), "rust")
      if (!onPath("cargo")) {
        // AC9: a test that calls a development tool says which one is missing, rather than breaking down.
        expect({ cargo: "not on the PATH", named: ran.text.toLowerCase().includes("cargo") }).toEqual({
          cargo: "not on the PATH",
          named: true,
        })
        return
      }
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "another version than versions.json says fails the check, and names both versions",
    () => {
      const where = place()
      says(where, "1.0.0")
      const ran = runCheck(where, "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("1.0.0")
      expect(ran.text.toLowerCase()).toContain("cargo")
      if (onPath("cargo")) expect(ran.text).toMatch(/cargo [0-9]+\.[0-9]+\.[0-9]+/)
    },
    SLOW,
  )

  test(
    "a PATH without cargo fails the check and names it, never leaving the part out",
    () => {
      const ran = runCheckWith(place(), pathWithout("cargo"), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text.toLowerCase()).toContain("cargo")
      expect(ran.text).not.toContain("no failure")
    },
    SLOW,
  )
})
