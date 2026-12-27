// The pictures of egui, with a cargo that only writes down what it is asked. That the real one draws
// what it should is proven beside the gallery, in rust/gallery/tests/it/pictures/.

import { afterEach, describe, expect, test } from "bun:test"
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { pathWithout, removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"

afterEach(removeSandboxes)

const place = () => sandbox({ write: { "rust/Cargo.toml": "[workspace]\n" } })

type Asked = { args: string[]; where: string; wish: string }

/** Makes the pictures in a copy, on a machine whose cargo says something and ends with `code`. */
function make(pages: string[], folder: (where: string) => string, scale = 1, code = 0) {
  const where = place()
  const tools = join(where, "fake")
  mkdirSync(tools)
  const cargo = `import { writeFileSync } from "node:fs"
import { join } from "node:path"
const asked = { args: process.argv.slice(2), where: process.cwd(), wish: process.env.PICKMAN_PICTURES }
writeFileSync(join(import.meta.dir, "asked.json"), JSON.stringify(asked))
console.log("trial, open: it breaks down")
process.exit(${code})
`
  writeFileSync(join(tools, "cargo.ts"), cargo)
  writeFileSync(join(tools, "cargo.bat"), `@"${process.execPath}" "%~dp0cargo.ts" %*\r\n`)
  writeFileSync(
    join(tools, "cargo"),
    `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/cargo.ts" "$@"\n`,
  )
  chmodSync(join(tools, "cargo"), 0o755)

  const env = pathWithout("cargo")
  env["PATH"] = `${tools}${process.platform === "win32" ? ";" : ":"}${env["PATH"]}`
  const one = ["bun", "tools/pictures/one.ts", "egui", folder(where), String(scale), ...pages]
  const ran = runIn(where, one, env)
  const file = join(tools, "asked.json")
  const asked = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Asked) : undefined
  return { ...ran, asked, where }
}

describe("the pictures of egui", () => {
  test(
    "come from the gallery, for the pages and in the scale that are asked for",
    () => {
      const ran = make(["spinner", "tokens"], (where) => join(where, "made here"), 2)
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.asked?.args.join(" ")).toBe(
        "test --package pickman-gallery --test it pictures::make -- --exact --ignored",
      )
      expect(ran.asked?.where).toBe(join(ran.where, "rust"))
      expect(JSON.parse(ran.asked?.wish ?? "null")).toEqual({
        pages: ["spinner", "tokens"],
        folder: join(ran.where, "made here"),
        scale: 2,
      })
    },
    SLOW,
  )

  test(
    "of every page go into a folder that is named from the root of the checkout",
    () => {
      const ran = make([], () => "made")
      expect(JSON.parse(ran.asked?.wish ?? "null")).toEqual({
        pages: [],
        folder: join(ran.where, "made"),
        scale: 1,
      })
    },
    SLOW,
  )

  test(
    "are not made when the gallery says that one cannot be, and what it said is heard",
    () => {
      const ran = make([], () => "made", 1, 101)
      expect(ran.code).not.toBe(0)
      expect(ran.text).toContain("trial, open: it breaks down")
      expect(ran.text).toContain("the gallery of egui ended with 101")
    },
    SLOW,
  )

  test(
    "are not made without cargo, which is named",
    () => {
      const ran = runIn(place(), ["bun", "tools/pictures/one.ts", "egui", "made", "1"], pathWithout("cargo"))
      expect(ran.code).not.toBe(0)
      expect(ran.text).toContain("cargo is not on the PATH")
    },
    SLOW,
  )
})
