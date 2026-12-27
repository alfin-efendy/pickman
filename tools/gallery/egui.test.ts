import { afterEach, describe, expect, test } from "bun:test"
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { pathWithout, removeSandboxes, runIn, sandbox } from "../check/sandbox"
import { SLOW } from "../check/slow"

afterEach(removeSandboxes)

const place = () => sandbox({ write: { "rust/Cargo.toml": "[workspace]\n" } })

/**
 * `bun run gallery egui` in a copy, on a machine whose cargo only writes down what it is asked and
 * where, and then ends with `code`.
 */
function gallery(args: string[], code = 0) {
  const where = place()
  const tools = join(where, "fake")
  mkdirSync(tools)
  writeFileSync(
    join(tools, "cargo.bat"),
    ["@echo off", 'cd> "%~dp0where.txt"', 'echo %*> "%~dp0asked.txt"', `exit /b ${code}`, ""].join("\r\n"),
  )
  writeFileSync(
    join(tools, "cargo"),
    [
      "#!/bin/sh",
      'here=$(dirname "$0")',
      'pwd > "$here/where.txt"',
      'echo "$@" > "$here/asked.txt"',
      `exit ${code}`,
      "",
    ].join("\n"),
  )
  chmodSync(join(tools, "cargo"), 0o755)

  const env = pathWithout("cargo")
  env["PATH"] = `${tools}${process.platform === "win32" ? ";" : ":"}${env["PATH"]}`
  const ran = runIn(where, ["bun", "run", "gallery", "egui", ...args], env)
  const read = (name: string) =>
    existsSync(join(tools, name)) ? readFileSync(join(tools, name), "utf8").trim() : undefined
  return { ...ran, asked: read("asked.txt"), where: read("where.txt")?.replaceAll("\\", "/") }
}

describe("bun run gallery egui", () => {
  test(
    "opens the page in a window, with its three switches set",
    () => {
      const ran = gallery(["tokens", "--mode", "dark", "--accent", "violet", "--motion", "reduced"])
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.asked).toBe(
        "run --package pickman-gallery -- tokens --mode dark --accent violet --motion reduced",
      )
      expect(ran.where).toEndWith("/rust")
    },
    SLOW,
  )

  test(
    "without a page and a choice it says nothing of them",
    () => {
      expect(gallery([]).asked).toBe("run --package pickman-gallery --")
    },
    SLOW,
  )

  test(
    "ends as the gallery ends",
    () => {
      expect(gallery(["tokn"], 2).code).toBe(2)
    },
    SLOW,
  )

  test(
    "a machine without cargo is told that it is missing",
    () => {
      const ran = runIn(place(), ["bun", "run", "gallery", "egui"], pathWithout("cargo"))
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("cargo is not on the PATH")
    },
    SLOW,
  )
})
