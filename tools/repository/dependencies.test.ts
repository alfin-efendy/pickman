import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const read = (path: string) => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), "utf8") : "")

/**
 * Every development tool of this plan stands in a lock file after ticket 02. A later ticket adds
 * none, so `bun install --frozen-lockfile` is the guard: a new dependency fails the install.
 */
describe("the lock files hold every development tool of the plan", () => {
  const manifest = () => JSON.parse(read("package.json"))
  const lock = () => read("bun.lock")

  test("the root manifest asks for the formatter, the type checks, Vite, Playwright and the lint of DESIGN.md", () => {
    const development = manifest().devDependencies ?? {}
    const tools = [
      "prettier",
      "prettier-plugin-svelte",
      "typescript",
      "svelte-check",
      "@sveltejs/ts-content-mapper",
      "vite",
      "@sveltejs/vite-plugin-svelte",
      "@sveltejs/package",
      "@playwright/test",
      "@google/design.md",
    ]
    expect(tools.filter((tool) => development[tool] === undefined)).toEqual([])
  })

  test("bun.lock resolves each of them, so a frozen install needs no network decision", () => {
    const text = lock()
    const tools = [
      "prettier",
      "prettier-plugin-svelte",
      "typescript",
      "svelte-check",
      "@sveltejs/ts-content-mapper",
      "vite",
      "@sveltejs/vite-plugin-svelte",
      "@sveltejs/package",
      "@playwright/test",
      "@google/design.md",
    ]
    expect(tools.filter((tool) => !text.includes(`"${tool}": ["${tool}@`))).toEqual([])
  })

  test("the oldest Svelte stands beside the newest, both at the versions of versions.json", () => {
    const versions = JSON.parse(read("versions.json"))
    const development = manifest().devDependencies ?? {}
    expect(development["svelte"]).toBe(versions.svelte.newest)
    expect(development["svelte-oldest"]).toBe(`npm:svelte@${versions.svelte.oldest}`)
    expect(lock()).toContain(`"svelte@${versions.svelte.newest}"`)
    expect(lock()).toContain(`"svelte@${versions.svelte.oldest}"`)
  })

  test("Playwright is pinned to the version of versions.json", () => {
    const versions = JSON.parse(read("versions.json"))
    expect((manifest().devDependencies ?? {})["@playwright/test"]).toBe(versions.playwright)
    expect(lock()).toContain(`"@playwright/test@${versions.playwright}"`)
  })

  test("the patch of TypeScript is made for the TypeScript that is installed", () => {
    const { devDependencies = {}, patchedDependencies = {} } = manifest()
    const patched = Object.keys(patchedDependencies).filter((name) => name.startsWith("typescript@"))
    const other =
      "Bun leaves out a patch for another version without a word, and TypeScript then fails under Bun on Linux. " +
      "Make the patch again with `bun patch typescript`: AGENTS.md, GitHub."
    expect(patched, other).toEqual([`typescript@${devDependencies.typescript}`])
  })

  test("Cargo.lock holds eframe, egui_kittest and serde_json", () => {
    const text = read("rust/Cargo.lock")
    const crates = ["eframe", "egui_kittest", "serde_json", "egui"]
    expect(crates.filter((crate) => !text.includes(`name = "${crate}"`))).toEqual([])
  })

  test("the Flutter package and gallery ask for flutter_test and integration_test", () => {
    expect(read("flutter/pickman/pubspec.yaml")).toContain("flutter_test:")
    expect(read("flutter/gallery/pubspec.yaml")).toContain("integration_test:")
    expect(read("flutter/gallery/pubspec.lock")).toContain("integration_test:")
  })
})
