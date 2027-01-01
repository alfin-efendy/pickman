import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { testNeedingPackage } from "../check/needs"

const ROOT = join(import.meta.dir, "..", "..")
const APPROVED = "docs/specs/2026-12-26-ui-kit-foundation/contracts/DESIGN.md"
const read = (path: string) => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), "utf8") : "")
const belowFrontMatter = (text: string) => text.split("\n---\n").slice(1).join("\n---\n")

describe("DESIGN.md", () => {
  test("stands at the root with the text of the approved file", () => {
    expect(belowFrontMatter(read(APPROVED)).length).toBeGreaterThan(1000)
    expect(belowFrontMatter(read("DESIGN.md"))).toBe(belowFrontMatter(read(APPROVED)))
  })

  testNeedingPackage("@google/design.md")(
    "the lint finds no error in it",
    () => {
      const ran = Bun.spawnSync([process.execPath, "x", "--bun", "@google/design.md", "lint", "DESIGN.md"], {
        cwd: ROOT,
        stdout: "pipe",
        stderr: "pipe",
      })
      const said = new TextDecoder().decode(ran.stdout) + new TextDecoder().decode(ran.stderr)
      // The text of the tool stands beside the code, so that a failure shows what the lint found.
      expect({ code: ran.exitCode, said }).toEqual({ code: 0, said: expect.stringContaining('"findings"') })
    },
    60_000,
  )
})
