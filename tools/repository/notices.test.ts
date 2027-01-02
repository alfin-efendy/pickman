import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const notices = () =>
  existsSync(join(ROOT, "THIRD_PARTY_NOTICES.md"))
    ? readFileSync(join(ROOT, "THIRD_PARTY_NOTICES.md"), "utf8")
    : ""

/** What stands below the heading of one project. */
const sectionOf = (project: string) =>
  notices()
    .split(/^## /m)
    .find((part) => part.startsWith(`${project}\n`)) ?? ""

/** The whole addresses in a file, each without the bracket or the full stop that a sentence puts behind it. */
const addressesIn = (code: string): string[] =>
  code.match(/https?:\/\/[^\s<>()[\]{}"'`]*[^\s<>()[\]{}"'`.,;:!?]/g) ?? []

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
    const fonts = {
      Inter: "Copyright (c) 2016 The Inter Project Authors (https://github.com/rsms/inter)",
      "JetBrains Mono":
        "Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)",
    }
    for (const [family, copyright] of Object.entries(fonts)) {
      const section = sectionOf(family)
      expect({ family, copyright: section.includes(copyright) }).toEqual({ family, copyright: true })
      expect(section).toContain("SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007")
      expect(section).toContain('THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND')
    }
  })

  test("names beui-native with the values that come from it and its MIT notice, apart from that of beUI", () => {
    const section = sectionOf("beui-native")
    for (const value of ["380 / 40 / 0.8", "`dragCloses`", "`dragSpeed`"]) expect(section).toContain(value)
    expect(section).toContain("MIT License")
    expect(section).toContain("Copyright (c) 2026 beUI and Saurabh\n")
    expect(section).toContain("Permission is hereby granted, free of charge, to any person obtaining a copy")
  })

  test("names Tailwind CSS with the values that come from its theme, and its MIT notice", () => {
    const section = sectionOf("Tailwind CSS")
    for (const value of ["cubic-bezier(0.4, 0, 0.2, 1)", "0 25px 50px -12px"])
      expect(section).toContain(value)
    expect(section).toContain("Copyright (c) Tailwind Labs, Inc.\n")
    expect(section).toContain("Permission is hereby granted, free of charge, to any person obtaining a copy")
  })

  test("names Oklab with the files that hold its constants, and the two licences that its author offers", () => {
    const section = sectionOf("Oklab")
    for (const file of [
      "web/svelte/src/behavior/accent.ts",
      "flutter/pickman/lib/src/behavior/accent.dart",
      "rust/crates/behavior/src/accent.rs",
    ]) {
      expect(section).toContain(`\`${file}\``)
      // One of the constants, and the address that says whose they are.
      const code = readFileSync(join(ROOT, file), "utf8")
      expect({ file, holds: code.includes("0.4122214708") || code.includes("0.412_221_470_8") }).toEqual({
        file,
        holds: true,
      })
      expect({ file, addresses: addressesIn(code) }).toEqual({
        file,
        addresses: expect.arrayContaining(["https://bottosson.github.io/posts/oklab/"]),
      })
    }
    expect(section).toContain("public domain")
    expect(section).toContain("Copyright (c) 2020 Björn Ottosson\n")
    expect(section).toContain(
      "Permission is hereby granted, free of charge, to any person obtaining a copy of",
    )
  })

  test("names Flutter with each folder that its template brought, and its BSD notice", () => {
    const section = sectionOf("Flutter")
    const platforms = readdirSync(join(ROOT, "flutter", "gallery"), { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() && ["android", "ios", "linux", "macos", "windows"].includes(entry.name),
      )
      .map((entry) => `\`flutter/gallery/${entry.name}/\``)
    expect(platforms).not.toEqual([])
    for (const folder of platforms) {
      expect({ folder, named: section.includes(folder) }).toEqual({ folder, named: true })
    }
    // The second stands over the pictures of the template, which come in a package of their own.
    for (const year of [2014, 2013]) {
      expect(section).toContain(`Copyright ${year} The Flutter Authors. All rights reserved.\n`)
    }
    for (const sentence of [
      "Redistributions of source code must retain the above copyright",
      "Redistributions in binary form must reproduce the above",
      "Neither the name of Google Inc. nor the names of its",
      "THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS",
    ]) {
      expect({ sentence, named: section.includes(sentence) }).toEqual({ sentence, named: true })
    }
  })

  test("has one section per project, so that a later ticket appends its own", () => {
    const text = notices()
    const sections = [...text.matchAll(/^## /gm)]
    expect(sections.length).toBeGreaterThanOrEqual(1)
    expect(text).toContain("## beUI")
  })
})
