import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const place = () => sandbox({ checks: ["20-web-versions.ts"] })

function says(where: string, change: (versions: Record<string, never>) => void): void {
  const file = join(where, "versions.json")
  const versions = JSON.parse(readFileSync(file, "utf8")) as Record<string, never>
  change(versions)
  writeFileSync(file, `${JSON.stringify(versions, null, 2)}\n`)
}

describe("the check for the versions of Playwright, its browsers and Svelte", () => {
  test(
    "passes with the versions that versions.json asks for",
    () => {
      const ran = runCheck(place(), "web")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  test(
    "another version of Playwright than versions.json says fails the check, naming both",
    () => {
      const where = place()
      says(where, (versions) => {
        versions["playwright"] = "1.0.0" as never
      })
      const ran = runCheck(where, "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("1.0.0")
      expect(ran.text).toContain("1.66.1")
    },
    SLOW,
  )

  test(
    "another revision of a browser than versions.json says fails the check, naming both",
    () => {
      const where = place()
      says(where, (versions) => {
        ;(versions["browsers"] as unknown as Record<string, string>)["chromium"] = "9999"
      })
      const ran = runCheck(where, "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("9999")
      expect(ran.text).toContain("chromium")
    },
    SLOW,
  )

  test(
    "another Svelte than the oldest or the newest of versions.json fails the check",
    () => {
      const where = place()
      says(where, (versions) => {
        ;(versions["svelte"] as unknown as Record<string, string>)["oldest"] = "5.0.0"
      })
      const ran = runCheck(where, "web")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("5.0.0")
      expect(ran.text).toContain("svelte")
    },
    SLOW,
  )

  test(
    "a browser that is not installed yet is a note, not a failure",
    () => {
      // Chromium is installed; Firefox and WebKit come with ticket 09. Until then they are notes.
      const ran = runCheck(place(), "web")
      expect(ran.code).toBe(0)
      expect(ran.text).toContain("note")
    },
    SLOW,
  )
})
