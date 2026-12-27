import { afterEach, describe, expect } from "bun:test"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { testNeeding } from "../check/needs"
import { ROOT } from "../check/sandbox"
import { SLOW } from "../check/slow"
import type { Gallery } from "../contracts/types"
import { make } from "./flutter"
import { decode } from "./png"

const withFlutter = testNeeding("flutter")

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A folder with a space in its name, as the one of a checkout may have. */
function folder(): string {
  const made = mkdtempSync(join(tmpdir(), "pickman pictures "))
  folders.push(made)
  return made
}

describe("the pictures of Flutter", () => {
  withFlutter(
    "stand under the name of their page and example, in both modes and in the scale that was asked for",
    async () => {
      const to = folder()
      await make(["spinner", "no-page-of-the-gallery"], to, 2)

      const file = readFileSync(join(ROOT, "design", "gallery", "spinner.json"), "utf8")
      const names = (JSON.parse(file) as Gallery).examples.map(({ name }) => name)
      expect(readdirSync(to)).toEqual(["spinner"])
      expect(readdirSync(join(to, "spinner")).sort()).toEqual(
        names.flatMap((name) => [`${name}.dark.png`, `${name}.light.png`]).sort(),
      )
      for (const name of readdirSync(join(to, "spinner"))) {
        const { width, height } = decode(readFileSync(join(to, "spinner", name)))
        expect([width, height]).toEqual([2 * 390, 2 * 812])
      }
    },
    SLOW,
  )

  withFlutter(
    "a picture that cannot be made breaks the run off",
    async () => {
      const file = join(folder(), "a file")
      writeFileSync(file, "")
      let fault: unknown
      try {
        await make(["spinner"], file, 1)
      } catch (error) {
        fault = error
      }
      expect(String(fault)).toContain("flutter test")
      expect(existsSync(file)).toBe(true)
    },
    SLOW,
  )
})
