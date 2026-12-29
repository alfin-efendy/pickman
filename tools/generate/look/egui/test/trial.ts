// A small copy of the Rust workspace in which the tests of the egui writer build what it writes: the
// crates of the kit as they are, and a gallery with nothing but its options, the mounts and the pages.
//
// It stands below rust/target/, so that cargo finds egui as this checkout has built it, and builds
// each trial again only where it has changed.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import type { Contract, Gallery } from "../../../../contracts/types"
import { ROOT } from "../../../../check/sandbox"
import { start, type Ran } from "../../../../check/tool"
import { filesOf } from "../../../writers/look-egui"

const TARGET = join(ROOT, "rust", "target")

export const contractIn = (path: string): Contract =>
  JSON.parse(readFileSync(join(ROOT, path), "utf8")) as Contract

export const source = (path: string): string => readFileSync(join(ROOT, path), "utf8")

/** The test contract under the name of a component: its value is a list while `multiple` is on. */
export const everyForm = (): Contract => ({
  ...contractIn("tools/contracts/test/every-form.json"),
  name: "ToggleGroup",
})

/** The component of the test contract, written by hand, with its generated look as a module. */
export const toggleGroup = (): string =>
  [
    source("tools/generate/look/egui/test/toggle_group.rs"),
    "",
    "#[rustfmt::skip]",
    "pub(crate) mod look;",
    "",
  ].join("\n")

/** One example for the first line of a list, because a page without one is refused. */
export const page = (...names: string[]): Gallery => ({
  examples: names.map((name) => ({ name })),
})

/** The first example of a page, as a person writes it, drawing nothing. */
export const EXAMPLE = "pub fn example(_: &mut eframe::egui::Ui) {}\n"

/**
 * What the workspace of a trial holds beside the generated files. Its crates carry the name of the
 * trial in their version: cargo tells crates in one target folder apart by name and version, not by
 * the workspace they stand in, and would take one trial, or this checkout, for the other.
 */
export function workspace(name: string): Record<string, string> {
  const real = source("rust/Cargo.toml")
  const version = /^version = "(.+)"$/m.exec(real)![1]!
  const manifest = real
    .replace(/^eframe = .*$/m, 'eframe = { path = "eframe" }')
    // Cargo minds a dependency that no crate of the trial names.
    .replace(/^(egui_kittest|serde_json) = .*$/gm, "")
    .replaceAll(`"${version}"`, `"${version}-${name}"`)
  const gallery = source("rust/gallery/Cargo.toml").replace(/\n\[dev-dependencies\][\s\S]*$/, "\n")
  return {
    "rust/Cargo.toml": manifest,
    "rust/Cargo.lock": source("rust/Cargo.lock"),
    "rust/LICENSE": source("rust/LICENSE"),
    "rust/clippy.toml": source("rust/clippy.toml"),
    // The gallery takes egui out of eframe. The window behind it takes minutes to build.
    "rust/eframe/Cargo.toml": [
      "[package]",
      'name = "eframe"',
      'version = "0.38.0"',
      'edition = "2024"',
      "",
      "[dependencies]",
      "egui.workspace = true",
      "",
      "[lints]",
      "workspace = true",
      "",
    ].join("\n"),
    "rust/eframe/src/lib.rs": "pub use egui;\n",
    // Of what components share, a look needs one module. The others may use components that no trial has.
    "rust/crates/egui/src/lib.rs": [
      "pub mod components;",
      "pub mod shared;",
      "pub mod theme;",
      "#[allow(unused_imports)]",
      "pub use components::*;",
      "",
    ].join("\n"),
    "rust/crates/egui/src/shared.rs": "pub mod look;\n",
    "rust/gallery/Cargo.toml": gallery,
    "rust/gallery/src/lib.rs": "pub mod components;\npub mod mounts;\npub mod options;\n",
    "rust/gallery/src/options.rs": source("rust/gallery/src/options.rs"),
  }
}

/** The crates of the kit, copied as they stand. The generated files of a trial replace some of them. */
const CRATES = ["tokens", "behavior", "egui"]

/**
 * Writes a trial with what the writer gives for these contracts, and the files of `more` over it. A
 * file that already says the same keeps its time, so that cargo does not build it again.
 */
export function trial(
  name: string,
  contracts: Contract[],
  galleries: Map<string, Gallery>,
  more: Record<string, string> = {},
): string {
  const place = join(TARGET, "look-egui", name)
  const files = workspace(name)
  for (const { path, content } of filesOf(contracts, galleries)) files[path] = content
  Object.assign(files, more)
  for (const crate of CRATES)
    for (const inside of ["Cargo.toml", "src", ...(crate === "tokens" ? ["fonts"] : [])]) {
      const from = join(ROOT, "rust", "crates", crate, inside)
      const to = join(place, "rust", "crates", crate, inside)
      if (inside === "src" && crate === "egui")
        rmSync(join(to, "components"), { recursive: true, force: true })
      if (existsSync(from)) cpSync(from, to, { recursive: true, preserveTimestamps: true })
    }
  rmSync(join(place, "rust", "gallery", "src", "components"), { recursive: true, force: true })
  for (const [path, content] of Object.entries(files)) {
    const file = join(place, ...path.split("/"))
    if (existsSync(file) && readFileSync(file, "utf8") === content) continue
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  return place
}

/** Cargo in a trial, with a warning as a failure. */
export const cargo = (place: string, ...args: string[]): Ran =>
  start(["cargo", ...args, "--config", 'build.warnings="deny"', "--message-format", "short"], {
    cwd: join(place, "rust"),
    env: { ...(process.env as Record<string, string>), CARGO_TARGET_DIR: TARGET },
  })
