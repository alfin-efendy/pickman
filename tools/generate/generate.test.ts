import { afterEach, describe, expect, test } from "bun:test"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { generate } from "./run"

const ROOT = join(import.meta.dir, "..", "..")
const GENERATED = [
  "web/svelte/src/tokens/tokens.css",
  "flutter/pickman/lib/src/tokens/tokens.dart",
  "rust/crates/tokens/src/tokens.rs",
]

const sandboxes: string[] = []

/** A copy of everything `bun run generate` reads, in a folder of its own. */
function sandbox(): string {
  const place = mkdtempSync(join(tmpdir(), "pickman-generate-"))
  sandboxes.push(place)
  for (const part of ["design", "tools"]) cpSync(join(ROOT, part), join(place, part), { recursive: true })
  mkdirSync(join(place, "web", "svelte", "src", "behavior"), { recursive: true })
  cpSync(
    join(ROOT, "web", "svelte", "src", "behavior", "accent.ts"),
    join(place, "web", "svelte", "src", "behavior", "accent.ts"),
  )
  for (const file of ["package.json", "bunfig.toml"]) cpSync(join(ROOT, file), join(place, file))
  // Git records no empty folder, so a fresh clone has no rules/ folder at all. A sandbox starts the same way.
  rmSync(join(place, "tools", "generate", "rules"), { recursive: true, force: true })
  return place
}

/** The folder a rule has to stand in. A test that lands a trial rule makes it, as ticket 03 will. */
function rulesDir(place: string): string {
  const folder = join(place, "tools", "generate", "rules")
  mkdirSync(folder, { recursive: true })
  return folder
}

function run(place: string) {
  const result = Bun.spawnSync(["bun", "run", "generate"], { cwd: place, stdout: "pipe", stderr: "pipe" })
  return {
    code: result.exitCode,
    out: new TextDecoder().decode(result.stdout),
    err: new TextDecoder().decode(result.stderr),
  }
}

afterEach(() => {
  for (const place of sandboxes.splice(0)) rmSync(place, { recursive: true, force: true })
})

describe("bun run generate", () => {
  test("writes every generated file and prints the path of each file that changed", () => {
    const place = sandbox()
    const first = run(place)
    // bun run itself echoes the command it starts; nothing else belongs on the error stream.
    expect({ code: first.code, err: first.err.trim() }).toEqual({
      code: 0,
      err: "$ bun tools/generate/index.ts",
    })
    for (const path of GENERATED) {
      expect({ path, written: existsSync(join(place, path)) }).toEqual({ path, written: true })
      expect(first.out).toContain(path)
    }
  })

  test("writes every generated file in a copy of tools/ that has no rules/ folder", () => {
    const place = sandbox()
    expect(existsSync(join(place, "tools", "generate", "rules"))).toBe(false)
    const first = run(place)
    expect({ code: first.code, err: first.err.trim() }).toEqual({
      code: 0,
      err: "$ bun tools/generate/index.ts",
    })
    expect(GENERATED.filter((path) => !existsSync(join(place, path)))).toEqual([])
  })

  test("a folder the generator scans that does not stand holds no module, and is no failure", async () => {
    const place = sandbox()
    const result = await generate({
      root: place,
      designRoot: join(place, "design"),
      rulesDir: join(place, "tools", "generate", "rules"),
      writersDir: join(place, "tools", "generate", "nowhere"),
      log: () => {},
      warn: () => {},
    })
    expect(result).toEqual({ code: 0, changed: [], refusals: [] })
  })

  test("prints the path of a changed file with forward slashes on Windows too", () => {
    const place = sandbox()
    const printed = run(place)
      .out.split("\n")
      .filter((line) => line.includes("tokens."))
    expect(printed.length).toBeGreaterThan(0)
    expect(printed.filter((line) => line.includes("\\"))).toEqual([])
  })

  test("a second run changes no file", () => {
    const place = sandbox()
    run(place)
    const before = GENERATED.map((path) => readFileSync(join(place, path), "utf8"))
    const second = run(place)
    expect(second.code).toBe(0)
    expect(GENERATED.filter((path) => second.out.includes(path))).toEqual([])
    expect(GENERATED.map((path) => readFileSync(join(place, path), "utf8"))).toEqual(before)
  })

  test("writes a file again once a token has changed", () => {
    const place = sandbox()
    run(place)
    const file = join(place, "design", "tokens", "base.tokens.json")
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(
        '"s16": { "$value": { "value": 16',
        '"s16": { "$value": { "value": 18',
      ),
    )
    const again = run(place)
    expect(again.code).toBe(0)
    expect(again.out).toContain("web/svelte/src/tokens/tokens.css")
    expect(readFileSync(join(place, GENERATED[0]!), "utf8")).toContain("--pm-space-s16: 18px;")
  })

  test("a rule that returns an entry stops the run, with its place and its reason", () => {
    const place = sandbox()
    writeFileSync(
      join(rulesDir(place), "trial.ts"),
      [
        'import type { GenerateInput, Refusal } from "../types"',
        "",
        "export function refuse(_input: GenerateInput): Refusal[] {",
        '  return [{ place: "design/tokens/light.tokens.json", reason: "the trial rule refuses every run" }]',
        "}",
        "",
      ].join("\n"),
    )
    const refused = run(place)
    expect(refused.code).toBe(1)
    expect(refused.out + refused.err).toContain("design/tokens/light.tokens.json")
    expect(refused.out + refused.err).toContain("the trial rule refuses every run")
    expect(GENERATED.filter((path) => existsSync(join(place, path)))).toEqual([])
  })

  test("a rule that returns an entry changes no file that already stands", () => {
    const place = sandbox()
    run(place)
    const before = GENERATED.map((path) => readFileSync(join(place, path), "utf8"))
    const file = join(place, "design", "tokens", "base.tokens.json")
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(
        '"s16": { "$value": { "value": 16',
        '"s16": { "$value": { "value": 18',
      ),
    )
    writeFileSync(
      join(rulesDir(place), "trial.ts"),
      [
        'import type { GenerateInput, Refusal } from "../types"',
        "",
        "export function refuse(_input: GenerateInput): Refusal[] {",
        '  return [{ place: "design/tokens/base.tokens.json", reason: "the trial rule refuses every run" }]',
        "}",
        "",
      ].join("\n"),
    )
    const refused = run(place)
    expect(refused.code).toBe(1)
    expect(GENERATED.map((path) => readFileSync(join(place, path), "utf8"))).toEqual(before)
  })

  test("the generated files in the repository are the ones the generator writes", () => {
    const place = sandbox()
    run(place)
    for (const path of GENERATED) {
      expect({ path, content: readFileSync(join(place, path), "utf8") }).toEqual({
        path,
        content: readFileSync(join(ROOT, path), "utf8"),
      })
    }
  })
})
