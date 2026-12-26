import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { onPath, pathWithout, removeSandboxes, runCheck, runCheckWith, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const place = () => sandbox({ checks: ["30-flutter-versions.ts"] })

function says(where: string, field: string, version: string): void {
  const file = join(where, "versions.json")
  const versions = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
  versions[field] = version
  writeFileSync(file, `${JSON.stringify(versions, null, 2)}\n`)
}

describe("the check for the version of Flutter", () => {
  test(
    "passes with the Flutter and the Dart that versions.json asks for",
    () => {
      const ran = runCheck(place(), "flutter")
      if (!onPath("flutter")) {
        // AC9: with Flutter off the PATH the test says so, rather than breaking down with no reason.
        expect({ flutter: "not on the PATH", named: ran.text.includes("Flutter") }).toEqual({
          flutter: "not on the PATH",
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
      if (!onPath("flutter")) {
        expect(runCheck(place(), "flutter").text).toContain("Flutter")
        return
      }
      const where = place()
      says(where, "flutter", "3.0.0")
      const ran = runCheck(where, "flutter")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("3.0.0")
      expect(ran.text).toContain(JSON.parse(readFileSync(join(place(), "versions.json"), "utf8")).flutter)
    },
    SLOW,
  )

  test(
    "another version of Dart than versions.json says fails the check as well",
    () => {
      if (!onPath("flutter")) {
        expect(runCheck(place(), "flutter").text).toContain("Flutter")
        return
      }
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
