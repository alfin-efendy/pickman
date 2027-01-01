import { describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { testNeeding } from "../check/needs"
import { SLOW } from "../check/slow"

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

  test("each carries the same version, which is 0.0.0 until 0.1.0", () => {
    const { version } = JSON.parse(read("package.json"))
    expect(version === "0.0.0" || Bun.semver.order(version, "0.1.0") >= 0).toBe(true)
    for (const path of ["web/svelte/package.json", "web/gallery/package.json"]) {
      expect({ path, version: JSON.parse(read(path)).version }).toEqual({ path, version })
    }
    expect(read("flutter/pickman/pubspec.yaml")).toContain(`\nversion: ${version}\n`)
    expect(read("flutter/gallery/pubspec.yaml")).toContain(`\nversion: ${version}\n`)
    expect(read("rust/Cargo.toml")).toContain(`\nversion = "${version}"\n`)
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

  test("asks for svelte as a peer, from 5.55.7", () => {
    expect(manifest().peerDependencies).toEqual({ svelte: "^5.55.7" })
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

  test("gives tokens, behavior and shared no path, and nothing inside them either", () => {
    const exports = manifest().exports
    // "./*" matches a path with a slash too, so each folder needs its own pattern beside its root.
    for (const folder of ["./tokens", "./tokens/*", "./behavior", "./behavior/*", "./shared", "./shared/*"]) {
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

  test("a folder inside tokens, behavior or shared finds nothing either, while a component folder resolves", () => {
    // The layout of a later ticket: each of these units is a folder with an index, not a file.
    // Built outside the checkout, so the real package keeps the layout it has today.
    const application = mkdtempSync(join(tmpdir(), "pickman-exports-"))
    const unit = ["tokens/ramp", "behavior/accent", "shared/portal", "button"]
    try {
      const installed = join(application, "node_modules", "@pickman", "svelte")
      mkdirSync(installed, { recursive: true })
      writeFileSync(join(installed, "package.json"), read("web/svelte/package.json"))
      for (const folder of unit) {
        mkdirSync(join(installed, "src", ...folder.split("/")), { recursive: true })
        writeFileSync(join(installed, "src", ...folder.split("/"), "index.ts"), "export const unit = 1\n")
      }
      const resolves = (path: string) => {
        try {
          Bun.resolveSync(`@pickman/svelte/${path}`, application)
          return true
        } catch {
          return false
        }
      }
      expect(Object.fromEntries(unit.map((folder) => [folder, resolves(folder)]))).toEqual({
        "tokens/ramp": false,
        "behavior/accent": false,
        "shared/portal": false,
        button: true,
      })
    } finally {
      rmSync(application, { recursive: true })
    }
  })
})

describe("pickman, the Flutter package", () => {
  test("switches publishing off with publish_to at the top level", () => {
    // `publish_to: none` is the switch: a real `pub publish` refuses with
    // "A private package cannot be published". Dart 3.14.4 ignores the field in a dry run, which
    // then only reports the missing README, CHANGELOG and repository, so this assertion is the
    // guard the criterion needs: take the field away, or indent it under another key, and it bites.
    const lines = read("flutter/pickman/pubspec.yaml").split("\n")
    expect(lines.filter((line) => line.trimEnd() === "publish_to: none")).toEqual(["publish_to: none"])
  })
})

const ran = (command: string[], cwd: string) => {
  const { exitCode, stdout, stderr } = Bun.spawnSync(command, { cwd: join(ROOT, cwd) })
  return { code: exitCode, out: stdout.toString(), err: stderr.toString() }
}

describe("the licences of the two fonts", () => {
  const LICENCES = ["Inter-LICENSE.txt", "JetBrainsMono-OFL.txt"]

  test("stand beside the fonts in each package that holds them, word for word", () => {
    for (const folder of ["web/svelte/src/tokens/fonts", "flutter/pickman/fonts", "rust/crates/tokens/fonts"])
      for (const file of LICENCES)
        expect({ folder, file, text: read(`${folder}/${file}`) }).toEqual({
          folder,
          file,
          text: read(`design/fonts/${file}`),
        })
  })

  testNeeding("cargo")(
    "are in the packed crate that holds the fonts",
    () => {
      const list = ["cargo", "package", "--list", "--allow-dirty", "--package", "pickman-tokens"]
      const { code, out, err } = ran(list, "rust")
      expect({ code, err }).toMatchObject({ code: 0 })
      const files = out.split(/\r?\n/).map((path) => path.replaceAll("\\", "/"))
      expect(files).toEqual(
        expect.arrayContaining(
          [...LICENCES, "Inter.ttf", "JetBrainsMono.ttf"].map((file) => `fonts/${file}`),
        ),
      )
    },
    SLOW,
  )
})

describe("the documentation pages", () => {
  const pages = () => readdirSync(join(ROOT, "docs", "components"))

  test(
    "are in the packed Svelte package",
    () => {
      const { code, out, err } = ran([process.execPath, "pm", "pack", "--dry-run"], "web/svelte")
      expect({ code, err }).toMatchObject({ code: 0 })
      expect(pages()).toContain("spinner.md")
      expect(pages().filter((page) => !out.includes(` docs/${page}`))).toEqual([])
    },
    SLOW,
  )

  testNeeding("cargo")(
    "are in the packed egui package",
    () => {
      const list = ["cargo", "package", "--list", "--allow-dirty", "--package", "pickman-egui"]
      const { code, out, err } = ran(list, "rust")
      expect({ code, err }).toMatchObject({ code: 0 })
      const files = out.split(/\r?\n/).map((path) => path.replaceAll("\\", "/"))
      expect(pages().filter((page) => !files.includes(`docs/${page}`))).toEqual([])
    },
    SLOW,
  )

  test(
    "are in the folder of the Flutter package, which holds all that git does not ignore",
    () => {
      const paths = pages().map((page) => `flutter/pickman/docs/${page}`)
      const differing = paths.filter(
        (path) => read(path) !== read(path.replace("flutter/pickman/docs", "docs/components")),
      )
      expect(differing).toEqual([])
      // It names what a rule ignores, and ends with 1 when it has named nothing.
      const { code, out } = ran(["git", "check-ignore", "--no-index", ...paths], ".")
      expect({ code, out }).toEqual({ code: 1, out: "" })
      expect(existsSync(join(ROOT, "flutter", "pickman", ".pubignore"))).toBe(false)
    },
    SLOW,
  )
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
      expect({ crate, tests: existsSync(join(ROOT, crate, "tests", "it", "main.rs")) }).toEqual({
        crate,
        tests: true,
      })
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
      "src/components.g.dart",
    ]) {
      expect({ module, exported: entry.includes(`export '${module}';`) }).toEqual({ module, exported: true })
    }
  })
})
