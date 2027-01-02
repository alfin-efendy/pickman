import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { plan } from "../../generate/run"
import { GENERATED_BY } from "../../generate/types"
import { removeSandboxes, runCheck, sandbox } from "../sandbox"
import { SLOW } from "../slow"

afterEach(removeSandboxes)

const GENERATED = [
  "web/svelte/src/tokens/tokens.css",
  "flutter/pickman/lib/src/tokens/tokens.dart",
  "rust/crates/tokens/src/tokens.rs",
]

/** The generator reads the accent rule from the Svelte package, and the examples of the galleries. */
const READS = [
  "web/svelte/src/behavior/accent.ts",
  "web/gallery/src/components",
  "flutter/gallery/lib/components",
  "rust/gallery/src/components",
]

/** Every file that a writer gives, so that a new writer needs no line here. */
const WRITTEN = (await plan()).files.map((file) => file.path)

/** A copy that holds everything the generator reads and writes, and the freshness check. */
const place = () =>
  sandbox({
    checks: ["11-design-generated.ts"],
    folders: ["design"],
    files: [...READS, ...WRITTEN],
    git: true,
  })

describe("the check for generated files", () => {
  test(
    "passes while every generated file is the one the generator writes",
    () => {
      const ran = runCheck(place(), "design")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toContain("no failure")
    },
    SLOW,
  )

  test(
    "one changed letter in a generated file fails the check, naming the file and bun run generate",
    () => {
      const where = place()
      const file = join(where, "web", "svelte", "src", "tokens", "tokens.css")
      writeFileSync(file, readFileSync(file, "utf8").replace("--pm-space-s16", "--pm-space-s17"))
      const ran = runCheck(where, "design")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("web/svelte/src/tokens/tokens.css")
      expect(ran.text).toContain("bun run generate")
      // The other two files are fresh, so they are not named.
      expect(ran.text).not.toContain("rust/crates/tokens/src/tokens.rs")
    },
    SLOW,
  )

  test(
    "names every generated file that differs, one by one",
    () => {
      const where = place()
      for (const path of GENERATED) {
        const file = join(where, ...path.split("/"))
        writeFileSync(file, `${readFileSync(file, "utf8")}\n`)
      }
      const ran = runCheck(where, "design")
      expect(ran.code).toBe(1)
      expect(GENERATED.filter((path) => !ran.text.includes(path))).toEqual([])
    },
    SLOW,
  )

  test(
    "files are compared byte by byte: one CRLF line end is a difference",
    () => {
      const where = place()
      const file = join(where, ...GENERATED[2]!.split("/"))
      const text = readFileSync(file, "utf8")
      writeFileSync(file, text.replace(`${GENERATED_BY}\n`, `${GENERATED_BY}\r\n`))
      const ran = runCheck(where, "design")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain(GENERATED[2]!)
    },
    SLOW,
  )

  test(
    "a generated file that is missing fails the check as well",
    () => {
      const where = sandbox({
        checks: ["11-design-generated.ts"],
        folders: ["design"],
        files: [...READS, GENERATED[0]!, GENERATED[1]!],
        git: true,
      })
      const ran = runCheck(where, "design")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain(GENERATED[2]!)
      expect(ran.text).toContain("bun run generate")
    },
    SLOW,
  )

  test(
    "the check writes no file: the copy keeps the letter that was changed",
    () => {
      const where = place()
      const file = join(where, "web", "svelte", "src", "tokens", "tokens.css")
      writeFileSync(file, readFileSync(file, "utf8").replace("--pm-space-s16", "--pm-space-s17"))
      runCheck(where, "design")
      expect(readFileSync(file, "utf8")).toContain("--pm-space-s17")
    },
    SLOW,
  )
})
