// The gate for unused crates and files of Rust, in copies of the repository with a small workspace of
// two crates that depend on nothing from a registry.

import { afterEach, describe, expect } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { onPath, removeSandboxes, runCheck, sandbox, trialRust } from "../sandbox"
import { SLOW } from "../slow"
import { readVersions } from "../versions"
import { run } from "./55-quality-rust-unused"

afterEach(removeSandboxes)

// It needs both: cargo-shear asks cargo what the workspace holds.
const test = testNeeding(onPath("cargo") ? "cargo-shear" : "cargo")

const BASE = trialRust("pub fn two() -> i32 {\n    2\n}\n")

/** A second crate, `spare`, beside the one of `trialRust`. */
const SPARE = {
  "rust/Cargo.toml": BASE["rust/Cargo.toml"]!.replace('"crates/trial"', '"crates/trial", "crates/spare"'),
  "rust/crates/spare/Cargo.toml": BASE["rust/crates/trial/Cargo.toml"]!.replace('"trial"', '"spare"'),
  "rust/crates/spare/src/lib.rs": "pub fn one() -> i32 {\n    1\n}\n",
}

const DEPENDS = `${BASE["rust/crates/trial/Cargo.toml"]}\n[dependencies]\nspare = { path = "../spare" }\n`

const copy = (write: Record<string, string> = {}) =>
  sandbox({
    checks: ["55-quality-rust-unused.ts"],
    write: { ...BASE, ...SPARE, ...write },
    git: true,
    modules: false,
  })

const check = (place: string) => run({ root: place, versions: readVersions(place) })

const clean = { failures: [], notes: [] }

describe("a crate that a manifest names and no code uses", () => {
  test(
    "fails, and the manifest and the crate are named, and the manifest stays as it was",
    () => {
      const place = copy({ "rust/crates/trial/Cargo.toml": DEPENDS })
      const { failures } = check(place)
      expect(failures).toEqual([
        { place: "rust/crates/trial/Cargo.toml:12", reason: "unused dependency `spare`" },
      ])
      expect(readFileSync(join(place, "rust/crates/trial/Cargo.toml"), "utf8")).toBe(DEPENDS)
    },
    SLOW,
  )

  test(
    "passes once the code uses it",
    () => {
      const place = copy({
        "rust/crates/trial/Cargo.toml": DEPENDS,
        "rust/crates/trial/src/lib.rs": "pub fn two() -> i32 {\n    spare::one() * 2\n}\n",
      })
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )

  test(
    "fails also when only the list of the workspace names it",
    () => {
      const manifest = `${SPARE["rust/Cargo.toml"]}\n[workspace.dependencies]\nspare = { path = "crates/spare" }\n`
      const { failures } = check(copy({ "rust/Cargo.toml": manifest }))
      expect(failures).toHaveLength(1)
      expect(failures[0]!.place).toStartWith("rust/Cargo.toml:")
      expect(failures[0]!.reason).toContain("`spare`")
    },
    SLOW,
  )

  test(
    "turns `bun run check quality` red",
    () => {
      const ran = runCheck(copy({ "rust/crates/trial/Cargo.toml": DEPENDS }), "quality")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("failed  55-quality-rust-unused.ts")
      expect(ran.text).toContain("rust/crates/trial/Cargo.toml:12: unused dependency `spare`")
    },
    SLOW,
  )
})

describe("a Rust file that no module names", () => {
  const NAMELESS = "no module names this file. Name it in one, or delete it."

  test(
    "fails and is named, in each crate, whether it is empty or not",
    () => {
      const { failures } = check(
        copy({
          "rust/crates/trial/src/deep/lost.rs": "pub fn lost() {}\n",
          "rust/crates/trial/src/void.rs": "",
          "rust/crates/spare/tests/it/main.rs": "",
          "rust/crates/spare/tests/it/gone.rs": "pub fn gone() {}\n",
        }),
      )
      expect(failures.sort((a, b) => a.place.localeCompare(b.place))).toEqual([
        { place: "rust/crates/spare/tests/it/gone.rs:1", reason: NAMELESS },
        { place: "rust/crates/trial/src/deep/lost.rs:1", reason: NAMELESS },
        { place: "rust/crates/trial/src/void.rs:1", reason: NAMELESS },
      ])
    },
    SLOW,
  )

  test(
    "is a note while git does not track it",
    () => {
      const place = copy()
      writeFileSync(join(place, "rust/crates/trial/src/loose.rs"), "pub fn loose() {}\n")
      const { failures, notes } = check(place)
      expect(failures).toEqual([])
      expect(notes).toHaveLength(1)
      expect(notes[0]).toStartWith("rust/crates/trial/src/loose.rs:1")
    },
    SLOW,
  )

  test(
    "is not an empty file that a module names",
    () => {
      const place = copy({
        "rust/crates/trial/src/lib.rs": "mod later;\n",
        "rust/crates/trial/src/later.rs": "",
      })
      expect(check(place)).toEqual(clean)
    },
    SLOW,
  )
})

describe("a check that cannot look", () => {
  testNeeding("git")(
    "fails on a machine without cargo-shear, and names the command that installs it",
    () => {
      const place = copy()
      const kept = process.env["PICKMAN"]
      process.env["PICKMAN"] = join(place, "no-tools")
      try {
        const { failures } = check(place)
        expect(failures).toHaveLength(1)
        expect(failures[0]!.reason).toContain("bun tools/quality/install.ts")
      } finally {
        if (kept === undefined) delete process.env["PICKMAN"]
        else process.env["PICKMAN"] = kept
      }
    },
    SLOW,
  )

  test(
    "fails for a manifest that cannot be read, and says why",
    () => {
      const { failures } = check(copy({ "rust/crates/spare/Cargo.toml": "[[[\n" }))
      expect(failures).toHaveLength(1)
      expect(failures[0]!.reason).toContain("crates/spare/Cargo.toml")
    },
    SLOW,
  )
})
