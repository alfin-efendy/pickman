import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const place = () => sandbox({ checks: ["10-design-versions.ts"] })

/** versions.json with one version changed, as a machine with another tool would look. */
function says(where: string, change: (versions: Record<string, unknown>) => void): void {
  const file = join(where, "versions.json")
  const versions = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
  change(versions)
  writeFileSync(file, `${JSON.stringify(versions, null, 2)}\n`)
}

describe("the check for the version of Bun", () => {
  test(
    "passes with the Bun that versions.json asks for",
    () => {
      const ran = runCheck(place(), "design")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "another version than versions.json says fails the check, and names both versions",
    () => {
      const where = place()
      says(where, (versions) => {
        versions["bun"] = "9.9.9"
      })
      const ran = runCheck(where, "design")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("9.9.9")
      expect(ran.text).toContain(Bun.version)
      expect(ran.text.toLowerCase()).toContain("bun")
    },
    SLOW,
  )

  test(
    "versions.json without the version of a tool stops the check, rather than passing it",
    () => {
      const where = place()
      says(where, (versions) => {
        delete versions["bun"]
      })
      const ran = runCheck(where, "design")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("versions.json")
      expect(ran.text).not.toContain("no failure")
    },
    SLOW,
  )
})
