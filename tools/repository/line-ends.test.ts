import { describe, expect, test } from "bun:test"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { SLOW } from "../check/slow"

const ROOT = join(import.meta.dir, "..", "..")

const git = (place: string, ...args: string[]) => {
  const result = Bun.spawnSync(["git", ...args], { cwd: place, stdout: "pipe", stderr: "pipe" })
  return {
    code: result.exitCode,
    out: new TextDecoder().decode(result.stdout),
    err: new TextDecoder().decode(result.stderr),
  }
}

/** The kinds of text file this repository holds. */
const FILES = [
  "a.ts",
  "a.svelte",
  "a.css",
  "a.json",
  "a.md",
  "a.dart",
  "a.rs",
  "a.toml",
  "a.yaml",
  "a.yml",
  "a.html",
  "a.lock",
  "LICENSE",
  ".gitignore",
  "folder/deep.ts",
]

describe("line ends", () => {
  test(
    "a fresh clone on Windows with core.autocrlf=true keeps LF in every text file",
    () => {
      const place = mkdtempSync(join(tmpdir(), "pickman-eol-"))
      try {
        expect(git(place, "init", "-q", "-b", "trial").code).toBe(0)
        git(place, "config", "core.autocrlf", "true")
        git(place, "config", "user.email", "trial@example.invalid")
        git(place, "config", "user.name", "Trial")
        // The repository's own rules, and nothing else, decide how a checkout looks.
        const rules = join(ROOT, ".gitattributes")
        if (existsSync(rules)) cpSync(rules, join(place, ".gitattributes"))
        mkdirSync(join(place, "folder"), { recursive: true })
        for (const file of FILES) writeFileSync(join(place, file), "one\ntwo\n")
        expect(git(place, "add", "-A").code).toBe(0)
        expect(git(place, "commit", "-q", "-m", "trial").code).toBe(0)
        for (const file of FILES) rmSync(join(place, file), { force: true })
        expect(git(place, "checkout", "--", ".").code).toBe(0)

        const listed = git(place, "ls-files", "--eol").out.trim().split("\n")
        expect(listed.filter((line) => line.includes("w/crlf"))).toEqual([])
        expect(listed.filter((line) => line.includes("i/crlf"))).toEqual([])
        expect(listed.length).toBe(FILES.length + 1)
      } finally {
        rmSync(place, { recursive: true, force: true })
      }
    },
    SLOW,
  )

  test(
    "git ls-files --eol lists no file of this repository with w/crlf",
    () => {
      const listed = git(ROOT, "ls-files", "--eol").out.trim().split("\n")
      expect(listed.filter((line) => line.includes("w/crlf"))).toEqual([])
      expect(listed.length).toBeGreaterThan(100)
    },
    SLOW,
  )

  test(
    "the rules settle the line ends and leave pictures and fonts alone",
    () => {
      const rules = Bun.file(join(ROOT, ".gitattributes"))
      expect(existsSync(join(ROOT, ".gitattributes"))).toBe(true)
      const text = readFileSync(join(ROOT, ".gitattributes"), "utf8")
      expect(text).toContain("* text=auto eol=lf")
      for (const binary of ["*.png", "*.ttf", "*.woff2"]) expect(text).toContain(`${binary} binary`)
      expect(rules.size).toBeGreaterThan(0)
    },
    SLOW,
  )
})
