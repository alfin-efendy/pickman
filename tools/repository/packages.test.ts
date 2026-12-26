import { describe, expect, test } from "bun:test"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const read = (path: string) => (existsSync(join(ROOT, path)) ? readFileSync(join(ROOT, path), "utf8") : "")

const PACKAGES = [
  { name: "@pickman/svelte", manifest: "web/svelte/package.json", licence: "web/svelte/LICENSE" },
  { name: "pickman", manifest: "flutter/pickman/pubspec.yaml", licence: "flutter/pickman/LICENSE" },
  { name: "pickman-tokens", manifest: "rust/crates/tokens/Cargo.toml", licence: "rust/LICENSE" },
  { name: "pickman-behavior", manifest: "rust/crates/behavior/Cargo.toml", licence: "rust/LICENSE" },
  { name: "pickman-egui", manifest: "rust/crates/egui/Cargo.toml", licence: "rust/LICENSE" },
]

const GALLERIES = ["web/gallery/package.json", "flutter/gallery/pubspec.yaml", "rust/gallery/Cargo.toml"]

const CRATES = ["rust/crates/tokens", "rust/crates/behavior", "rust/crates/egui", "rust/gallery"]

describe("the five packages and the three galleries", () => {
  test("each stands in the folder of the spec", () => {
    const missing = [...PACKAGES.map((entry) => entry.manifest), ...GALLERIES].filter(
      (path) => !existsSync(join(ROOT, path)),
    )
    expect(missing).toEqual([])
  })

  test("each carries the version 0.0.0", () => {
    expect(JSON.parse(read("web/svelte/package.json")).version).toBe("0.0.0")
    expect(read("flutter/pickman/pubspec.yaml")).toContain("\nversion: 0.0.0\n")
    expect(read("flutter/gallery/pubspec.yaml")).toContain("\nversion: 0.0.0\n")
    expect(read("rust/Cargo.toml")).toContain('version = "0.0.0"')
    for (const crate of CRATES) expect(read(`${crate}/Cargo.toml`)).toContain("version.workspace = true")
  })

  test("each says All rights reserved and cannot be published", () => {
    for (const entry of PACKAGES) {
      expect({ package: entry.name, licence: read(entry.licence).includes("All rights reserved") }).toEqual({
        package: entry.name,
        licence: true,
      })
    }
    expect(JSON.parse(read("web/svelte/package.json")).private).toBe(true)
    expect(read("flutter/pickman/pubspec.yaml")).toContain("publish_to: none")
    expect(read("rust/Cargo.toml")).toContain("publish = false")
    for (const crate of CRATES) expect(read(`${crate}/Cargo.toml`)).toContain("publish.workspace = true")
  })
})

describe("@pickman/svelte", () => {
  const manifest = () => JSON.parse(read("web/svelte/package.json"))

  test("asks for svelte as a peer, from 5.46.4", () => {
    expect(manifest().peerDependencies).toEqual({ svelte: "^5.46.4" })
  })

  test("pulls nothing into an application", () => {
    expect(manifest().dependencies).toBeUndefined()
  })

  test("gives each folder of a component a path of its own, by one wildcard, pointing at the sources", () => {
    const exports = manifest().exports
    expect(exports["./*"]).toEqual({
      svelte: "./src/*/index.ts",
      types: "./src/*/index.ts",
      default: "./src/*/index.ts",
    })
  })

  test("gives tokens, behavior and shared no path", () => {
    const exports = manifest().exports
    for (const folder of ["./tokens", "./behavior", "./shared"]) {
      expect({ folder, path: exports[folder] }).toEqual({ folder, path: null })
    }
  })

  test("an import of @pickman/svelte/behavior finds nothing", () => {
    // From the gallery, which uses the package as an application does.
    const application = join(ROOT, "web", "gallery")
    // The package itself resolves, so a failure below is the blocked folder, not a missing link.
    expect(Bun.resolveSync("@pickman/svelte/package.json", application)).toContain("package.json")
    expect(() => Bun.resolveSync("@pickman/svelte/behavior", application)).toThrow()
    expect(() => Bun.resolveSync("@pickman/svelte/behavior/accent", application)).toThrow()
  })
})

describe("the Rust workspace", () => {
  const workspace = () => read("rust/Cargo.toml")

  test("has edition 2024 and asks for Rust 1.95 or newer", () => {
    expect(workspace()).toContain('edition = "2024"')
    expect(workspace()).toContain('rust-version = "1.95"')
    for (const crate of CRATES) {
      expect({ crate, manifest: read(`${crate}/Cargo.toml`) }).toMatchObject({
        crate,
        manifest: expect.stringContaining("edition.workspace = true"),
      })
    }
  })

  test("forbids unsafe code and denies unwrap and expect", () => {
    expect(workspace()).toContain('unsafe_code = "forbid"')
    expect(workspace()).toContain('unwrap_used = "deny"')
    expect(workspace()).toContain('expect_used = "deny"')
    for (const crate of CRATES) expect(read(`${crate}/Cargo.toml`)).toContain("[lints]\nworkspace = true")
  })

  test("has no crate features", () => {
    for (const crate of CRATES) expect(read(`${crate}/Cargo.toml`)).not.toContain("[features]")
  })

  test("holds the three crates and the gallery, each with one integration binary", () => {
    expect(workspace()).toContain('members = ["crates/tokens", "crates/behavior", "crates/egui", "gallery"]')
    for (const crate of ["rust/crates/tokens", "rust/crates/behavior", "rust/crates/egui"]) {
      expect({ crate, tests: existsSync(join(ROOT, crate, "tests", "it", "main.rs")) }).toEqual({ crate, tests: true })
    }
  })
})

describe("the entry files name every module of the plan", () => {
  test("pickman-tokens names fonts and icons", () => {
    const entry = read("rust/crates/tokens/src/lib.rs")
    for (const module of ["fonts", "icons"]) expect(entry).toContain(`pub mod ${module};`)
    expect(existsSync(join(ROOT, "rust/crates/tokens/src/fonts.rs"))).toBe(true)
    expect(existsSync(join(ROOT, "rust/crates/tokens/src/icons.rs"))).toBe(true)
  })

  test("pickman-behavior names its twelve units", () => {
    const entry = read("rust/crates/behavior/src/lib.rs")
    const units = [
      "accent",
      "curve",
      "filter",
      "group",
      "hover",
      "letters",
      "placement",
      "presence",
      "spring",
      "toast_queue",
      "type_ahead",
      "words",
    ]
    const missing = units.filter((unit) => !entry.includes(`pub mod ${unit};`))
    const noFile = units.filter((unit) => !existsSync(join(ROOT, `rust/crates/behavior/src/${unit}.rs`)))
    expect({ missing, noFile }).toEqual({ missing: [], noFile: [] })
  })

  test("pickman-egui names components, shared and theme, the last two hidden", () => {
    const entry = read("rust/crates/egui/src/lib.rs")
    expect(entry).toContain("pub mod components;")
    expect(entry).toContain("#[doc(hidden)]\npub mod shared;")
    expect(entry).toContain("#[doc(hidden)]\npub mod theme;")
  })

  test("pickman.dart exports the theme, the icons, the words and the list of components", () => {
    const entry = read("flutter/pickman/lib/pickman.dart")
    for (const module of [
      "src/theme/theme.dart",
      "src/tokens/icons.dart",
      "src/behavior/words.dart",
      "src/components/components.dart",
    ]) {
      expect({ module, exported: entry.includes(`export '${module}';`) }).toEqual({ module, exported: true })
    }
  })
})
