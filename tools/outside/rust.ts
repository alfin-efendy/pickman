// The Rust application, of edition 2021 as Ryuzi is.

import { cpSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { opens, step, write } from "./job"
import type { Built, Job } from "./job"
import { fromCargo } from "./lists"

const CRATES = ["pickman-behavior", "pickman-egui", "pickman-tokens"]

export function rust({ source, sources, folder, say }: Job): Built {
  const workspace = join(source.root, "rust")
  const { dependencies } = (
    Bun.TOML.parse(readFileSync(join(workspace, "Cargo.toml"), "utf8")) as {
      workspace: { dependencies: Record<string, unknown> }
    }
  ).workspace
  // The versions that the kit is built with, so that none is written down here.
  const of = (name: string) => `${name} = ${JSON.stringify(dependencies[name])}`
  const kit = source.git
    ? `pickman-egui = { git = ${JSON.stringify(source.git.url)}, tag = ${JSON.stringify(source.git.tag)} }`
    : `pickman-egui = { path = ${JSON.stringify(join(workspace, "crates", "egui"))} }`

  // What Cargo builds lands here, whatever this machine has set for all others.
  const env = { CARGO_TARGET_DIR: join(folder, "target") }
  const cargo = (place: string, ...args: string[]) => step(["cargo", ...args], place, env)
  const manifest = (place: string, needs: string[], tests: string[]) => {
    const head = ["[package]", 'name = "outside"', 'version = "0.0.0"', 'edition = "2021"']
    const all = [...head, "", "[dependencies]", ...needs, "", "[dev-dependencies]", ...tests, ""]
    write(place, "Cargo.toml", all.join("\n"))
    // Cargo takes out what is not needed and keeps the versions of the rest.
    cpSync(join(workspace, "Cargo.lock"), join(place, "Cargo.lock"))
  }
  const list = (place: string) =>
    fromCargo(cargo(place, "tree", "--prefix", "none", "--edges", "normal,build,dev", "--target", "all"))
  /** What a package pulls in that needs these alone. */
  const listOf = (name: string, needs: string[], tests: string[] = []) => {
    const place = `${folder} ${name}`
    manifest(place, needs, tests)
    write(place, "src/lib.rs", "")
    return list(place)
  }

  say("builds, presses the Button, and opens its window, which takes some minutes")
  cpSync(sources, folder, { recursive: true })
  manifest(folder, [of("eframe"), kit], [of("egui_kittest")])
  const strict = ["--config", 'build.warnings="deny"']
  cargo(folder, "test", ...strict)
  cargo(folder, "build", ...strict)
  const program = join("target", "debug", process.platform === "win32" ? "outside.exe" : "outside")
  opens(join(folder, program), folder)

  const crates = CRATES.map((name) => `${name} ${source.version}`)
  return {
    open: program,
    comparisons: [
      {
        what: "the application, which has egui already for its window",
        without: listOf("without the kit", [of("eframe")], [of("egui_kittest")]),
        with: list(folder),
        adds: crates,
      },
      {
        what: "a package that has nothing yet, where egui and what egui needs come along",
        without: [],
        with: listOf("with the kit alone", [kit]),
        adds: [...crates, ...listOf("with egui alone", [of("egui")])],
      },
    ],
  }
}
