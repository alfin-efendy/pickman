import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const notices = () =>
  existsSync(join(ROOT, "THIRD_PARTY_NOTICES.md"))
    ? readFileSync(join(ROOT, "THIRD_PARTY_NOTICES.md"), "utf8")
    : ""

describe("THIRD_PARTY_NOTICES.md", () => {
  test("names beUI with its MIT notice", () => {
    const text = notices()
    expect(text).toContain("beUI")
    expect(text).toContain("MIT License")
    expect(text).toContain("Copyright (c) 2026 Saurabh Chauhan")
    for (const sentence of [
      "Permission is hereby granted, free of charge, to any person obtaining a copy",
      "The above copyright notice and this permission notice shall be included in all",
      'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND',
    ]) {
      expect(text).toContain(sentence)
    }
  })

  test("says which values come from beUI", () => {
    const text = notices()
    for (const value of ["#fcfcfc", "#171717", "cubic-bezier(0.16, 1, 0.3, 1)", "500 / 30 / 0.6", "685.4"]) {
      expect({ value, named: text.includes(value) }).toEqual({ value, named: true })
    }
    expect(text).toContain("research/beui-style.md")
  })

  test("says of the shadows what was changed from beUI's own, as it does of the colours", () => {
    const bullet = notices()
      .split("\n- **")
      .find((part) => part.startsWith("Shadows"))
    expect(bullet).toBeDefined()
    // beUI's code gives the bottom sheet this shadow; pickman gives it the dialog one instead.
    expect({ bullet: "Shadows", names: (bullet ?? "").includes("0 20px 25px -5px") }).toEqual({
      bullet: "Shadows",
      names: true,
    })
  })

  test("has one section per project, so that a later ticket appends its own", () => {
    const text = notices()
    const sections = [...text.matchAll(/^## /gm)]
    expect(sections.length).toBeGreaterThanOrEqual(1)
    expect(text).toContain("## beUI")
  })
})
