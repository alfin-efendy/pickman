import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { pathWithout, removeSandboxes, runCheck, runCheckWith, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const testWithFlutter = testNeeding("flutter")

const place = () => sandbox({ checks: ["30-flutter-versions.ts"] })

function says(where: string, field: string, version: string): void {
  const file = join(where, "versions.json")
  const versions = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
  versions[field] = version
  writeFileSync(file, `${JSON.stringify(versions, null, 2)}\n`)
}

describe("the check for the version of Flutter", () => {
  testWithFlutter(
    "passes with the Flutter and the Dart that versions.json asks for",
    () => {
      const ran = runCheck(place(), "flutter")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    SLOW,
  )

  testWithFlutter(
    "another version than versions.json says fails the check, and names both versions",
    () => {
      const where = place()
      says(where, "flutter", "3.0.0")
      const ran = runCheck(where, "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("3.0.0")
      expect(ran.text).toContain(JSON.parse(readFileSync(join(place(), "versions.json"), "utf8")).flutter)
    },
    SLOW,
  )

  testWithFlutter(
    "another version of Dart than versions.json says fails the check as well",
    () => {
      const where = place()
      says(where, "dart", "3.0.0")
      const ran = runCheck(where, "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("3.0.0")
      expect(ran.text).toContain("Dart")
    },
    SLOW,
  )

  test(
    "a PATH without Flutter fails the check and names Flutter, never leaving the part out",
    () => {
      const ran = runCheckWith(place(), pathWithout("flutter"), "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("Flutter")
      expect(ran.text).toContain("PATH")
      expect(ran.text).not.toContain("no failure")
    },
    SLOW,
  )
})
