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

  test("says at its top which files of others reach a user", () => {
    const [opening] = notices().split(/^## /m)
    expect(opening).not.toContain("Everything that reaches a user of pickman is written in this repository")
    for (const family of ["Inter", "JetBrains Mono"]) expect(opening).toContain(family)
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

  test("names Inter and JetBrains Mono, each in a section with its copyright and its licence", () => {
    const sections = notices().split(/^## /m)
    const fonts = {
      Inter: "Copyright (c) 2016 The Inter Project Authors (https://github.com/rsms/inter)",
      "JetBrains Mono":
        "Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)",
    }
    for (const [family, copyright] of Object.entries(fonts)) {
      const section = sections.find((part) => part.startsWith(`${family}\n`)) ?? ""
      expect({ family, copyright: section.includes(copyright) }).toEqual({ family, copyright: true })
      expect(section).toContain("SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007")
      expect(section).toContain('THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND')
    }
  })

  test("has one section per project, so that a later ticket appends its own", () => {
    const text = notices()
    const sections = [...text.matchAll(/^## /gm)]
    expect(sections.length).toBeGreaterThanOrEqual(1)
    expect(text).toContain("## beUI")
  })
})
