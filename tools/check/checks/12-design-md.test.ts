import { afterEach, describe, expect, test } from "bun:test"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { ROOT, removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"
import { readVersions } from "../versions"
import { run } from "./12-design-md"

const places: string[] = []
afterEach(() => {
  removeSandboxes()
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
})

const APPROVED = readFileSync(
  join(ROOT, "docs/specs/2026-12-26-ui-kit-foundation/contracts/DESIGN.md"),
  "utf8",
)

/** The approved file with one text replaced, once it is sure that the text stands there. */
function changed(from: string, to: string): string {
  expect(APPROVED).toContain(from)
  return APPROVED.replace(from, to)
}

/** `bun run check design` in a copy with this DESIGN.md. */
function checkWith(text: string) {
  const place = sandbox({
    checks: ["12-design-md.ts"],
    folders: ["design"],
    files: ["web/svelte/src/behavior/accent.ts"],
    write: { "DESIGN.md": text },
    modules: false,
  })
  return runCheck(place, "design")
}

/** What the check itself gives for a root with this DESIGN.md. */
function failures(text?: string) {
  const root = mkdtempSync(join(tmpdir(), "pickman-design-md-"))
  places.push(root)
  cpSync(join(ROOT, "design", "tokens"), join(root, "design", "tokens"), { recursive: true })
  if (text !== undefined) writeFileSync(join(root, "DESIGN.md"), text)
  return run({ root, versions: readVersions(ROOT) }).failures
}

const reasons = (from: string, to: string) => failures(changed(from, to)).map((failure) => failure.reason)

describe("the check for the values of DESIGN.md that are kept by hand", () => {
  test("passes with the approved file", () => {
    expect(failures(APPROVED)).toEqual([])
  })

  test(
    "a duration in motion that no token has fails bun run check design, by its entry",
    () => {
      const ran = checkWith(changed("  leave:\n    duration: 160ms", "  leave:\n    duration: 150ms"))
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("DESIGN.md: motion.leave.duration is 150ms, and no token has it")
    },
    SLOW,
  )

  test(
    "a colour in components that no token has fails bun run check design, by its entry",
    () => {
      const ran = checkWith(changed('"{colors.dark.on-primary}"', '"#123456"'))
      expect(ran.code).toBe(1)
      expect(ran.text).toContain(
        "DESIGN.md: components.button-primary-dark.textColor is #123456, and no token has it",
      )
    },
    SLOW,
  )

  test("a reference to a colour that no token has fails, by its entry", () => {
    expect(reasons('"{colors.light.primary}"', '"{colors.light.accent}"')).toEqual([
      "components.button-primary-light.backgroundColor is {colors.light.accent}, and no token has it",
    ])
  })

  test("a colour that a token has may be written out, in either case of its letters", () => {
    expect(reasons('"{colors.light.primary}"', '"#ee343b"')).toEqual([])
    expect(reasons('"{colors.light.primary}"', '"#EE343B"')).toEqual([])
  })

  test("a curve in motion that no token has fails, by its entry", () => {
    expect(reasons("cubic-bezier(0.4, 0, 0.2, 1)", "cubic-bezier(0.4, 0, 0.3, 1)")).toEqual([
      "motion.colour.timingFunction is cubic-bezier(0.4, 0, 0.3, 1), and no token has it",
    ])
  })

  test("every other value in components is compared as well", () => {
    const entry = "components.button-primary-light"
    expect(reasons("height: 40px", "height: 41px")).toEqual([`${entry}.height is 41px, and no token has it`])
    expect(reasons("padding: 0 20px", "padding: 0 21px")).toEqual([
      `${entry}.padding is 0 21px, and no token has it`,
    ])
    expect(reasons('"{rounded.full}"', '"{rounded.none}"')).toEqual([
      `${entry}.rounded is {rounded.none}, and no token has it`,
    ])
    expect(reasons('"{typography.label}"', '"{typography.lable}"')).toEqual([
      `${entry}.typography is {typography.lable}, and no token has it`,
    ])
  })

  test("a reference has to point at a value of the right kind", () => {
    for (const reference of ["{rounded.full}", "{colors.light}"])
      expect(reasons('"{colors.light.primary}"', `"${reference}"`)).toEqual([
        `components.button-primary-light.backgroundColor is ${reference}, and no token has it`,
      ])
  })

  test("a file that is missing, or lost one of the two groups, fails", () => {
    expect(failures()).toEqual([{ place: "DESIGN.md", reason: "this file is missing" }])
    expect(reasons("\nmotion:\n", "\nmoves:\n")).toEqual(["the front matter has no group motion"])
    expect(reasons("\ncomponents:\n", "\nparts:\n")).toEqual(["the front matter has no group components"])
  })
})
