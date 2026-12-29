import { afterEach, describe, expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { parseColor } from "../../../web/svelte/src/behavior/accent"
import { readTokens } from "../tokens"
import { write } from "./design-md"

const CONTRACTS = join(import.meta.dir, "../../../docs/specs/2026-12-26-ui-kit-foundation/contracts")
const APPROVED = readFileSync(join(CONTRACTS, "DESIGN.md"), "utf8")
const GROUPS = ["colors", "typography", "rounded", "spacing", "springs"]

const places: string[] = []
afterEach(() => {
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
})

function rootWith(text?: string): string {
  const place = mkdtempSync(join(tmpdir(), "pickman-design-md-"))
  places.push(place)
  if (text !== undefined) writeFileSync(join(place, "DESIGN.md"), text)
  return place
}

/** The approved file with every value of the five generated groups taken out. */
const EMPTIED = GROUPS.reduce(
  (text, group) => text.replace(new RegExp(`^${group}:\\n(?: .*\\n)+`, "m"), `${group}:\n  gone: true\n`),
  APPROVED,
)

describe("the writer of DESIGN.md", () => {
  test("writes the five groups from the token files of the spec as the approved file has them", () => {
    expect(EMPTIED.match(/ {2}gone: true/g)).toHaveLength(5)
    const files = write({ root: rootWith(EMPTIED), tokens: readTokens(CONTRACTS) })
    // The whole file, so motion, components and the text are proven to stand as they stood.
    expect(files).toEqual([{ path: "DESIGN.md", content: APPROVED }])
  })

  test("a changed token changes its line and no other", () => {
    const tokens = readTokens(CONTRACTS)
    tokens.set("color.card", { ...tokens.get("color.card")!, dark: parseColor("#1d1d1d") })
    const [file] = write({ root: rootWith(APPROVED), tokens })
    expect(file?.content).toBe(APPROVED.replace('card: "#1c1c1c"', 'card: "#1d1d1d"'))
  })

  test("a new colour stands in both modes without a change to the writer", () => {
    const tokens = readTokens(CONTRACTS)
    const name = "color.cardStrong"
    tokens.set(name, { ...tokens.get("color.card")!, name, path: name.split(".") })
    const [file] = write({ root: rootWith(APPROVED), tokens })
    expect(file?.content).toContain('    card-strong: "#f5f5f5"\n')
    expect(file?.content).toContain('    card-strong: "#1c1c1c"\n')
  })

  /** The approved file with springs, its last generated group, moved below components. */
  const SPRINGS = /^springs:\n(?: .*\n)+/m.exec(APPROVED)![0]
  const SPRINGS_LAST = APPROVED.replace(SPRINGS, "").replace("\n---\n", `\n${SPRINGS}---\n`)

  /** The text with a line put before the last line of each generated group. */
  const withInside = (text: string, line: string) =>
    GROUPS.reduce(
      (all, group) =>
        all.replace(
          new RegExp(`^(${group}:\\n(?: .*\\n)*)( .*\\n)`, "m"),
          (_, above, last) => above + line + last,
        ),
      text,
    )

  const written = (text: string) => write({ root: rootWith(text), tokens: readTokens(CONTRACTS) })[0]?.content

  for (const [what, line] of [
    ["a blank line", "\n"],
    ["a comment at the margin", "# by hand: kept?\n"],
    ["an indented comment", "  # by hand\n"],
    ["a list at the margin", "- by hand: 1px\n"],
  ] as const) {
    test(`${what} inside a group is replaced with the group`, () => {
      const text = withInside(APPROVED, line)
      expect(text.length).toBe(APPROVED.length + 5 * line.length)
      expect(written(text)).toBe(APPROVED)
    })

    test(`${what} inside the group that ends the front matter is replaced with the group`, () => {
      expect(SPRINGS_LAST).toContain("    mass: 0.8\n---\n")
      expect(written(withInside(SPRINGS_LAST, line))).toBe(SPRINGS_LAST)
    })
  }

  test("a comment on the line of a group is replaced with the group", () => {
    expect(written(APPROVED.replace("\nrounded:\n", "\nrounded: # by hand\n"))).toBe(APPROVED)
  })

  test("blank lines and comments between a group and the next key, or the end, stay as they stand", () => {
    const note = "\n# Written by hand: see below.\n  \n"
    const between = APPROVED.replace("\nmotion:\n", `\n${note}motion:\n`)
    expect(written(between)).toBe(between)
    const atTheEnd = SPRINGS_LAST.replace("\n---\n", `\n${note}---\n`)
    expect(written(atTheEnd)).toBe(atTheEnd)
  })

  test("blank lines and comments inside a group written by hand stay as they stand", () => {
    const text = APPROVED.replace("\n  leave:\n", "\n\n# Quicker than entering.\n  leave:\n")
    expect(written(text)).toBe(text)
  })

  test("a front matter without one of the groups stops the run, also when the text has such a line", () => {
    const text = APPROVED.replace("\nrounded:\n", "\ncorners:\n")
    const tokens = readTokens(CONTRACTS)
    for (const standing of [text, `${text}\nrounded:\n  mark: 1px\n`])
      expect(() => write({ root: rootWith(standing), tokens })).toThrow(/DESIGN\.md.*rounded/)
  })

  test("writes no DESIGN.md where none stands, because its text is written by hand", () => {
    expect(write({ root: rootWith(), tokens: readTokens(CONTRACTS) })).toEqual([])
  })
})
