// The Flutter application: what `flutter create` makes, with Material in it, and the kit beside that.

import { cpSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

import { opens, step, write } from "./job"
import type { Built, Job } from "./job"
import { fromPub } from "./lists"

/** What this system is called for `flutter create` and `flutter build`. */
const DESKTOP = { win32: "windows", darwin: "macos" }[process.platform as string] ?? "linux"

const ASKS = "dependencies:\n  flutter:\n    sdk: flutter\n"

export function flutter({ source, sources, folder, say }: Job): Built {
  const create = (place: string) =>
    step(
      ["flutter", "create", "--no-pub", "--platforms", DESKTOP, "--project-name", "outside", place],
      source.root,
    )
  const list = (place: string) => {
    step(["flutter", "pub", "get"], place)
    return fromPub(step(["flutter", "pub", "deps", "--json"], place))
  }

  say(`installs, reads the types, presses the Button, and builds for ${DESKTOP}`)
  const bare = `${folder} without the kit`
  create(folder)
  create(bare)
  // They belong to the application that Flutter made up.
  rmSync(join(folder, "test"), { recursive: true })
  rmSync(join(folder, "lib"), { recursive: true })
  cpSync(sources, folder, { recursive: true })

  // The analyzer wants a path with slashes, on Windows too.
  const kit = source.git
    ? { git: { url: source.git.url, ref: source.git.tag, path: "flutter/pickman" } }
    : { path: join(source.root, "flutter", "pickman").replaceAll("\\", "/") }
  const manifest = readFileSync(join(folder, "pubspec.yaml"), "utf8").replaceAll("\r\n", "\n")
  if (!manifest.includes(ASKS))
    throw new Error("the pubspec.yaml of `flutter create` has no place for the kit")
  // JSON is YAML too.
  const line = `  pickman: ${JSON.stringify(kit)}\n`
  write(
    folder,
    "pubspec.yaml",
    manifest.replace(ASKS, () => ASKS + line),
  )

  const comparison = {
    what: "the application",
    without: list(bare),
    with: list(folder),
    adds: [`pickman ${source.version}`],
  }
  step(["flutter", "analyze"], folder)
  step(["flutter", "test"], folder)
  step(["flutter", "build", DESKTOP], folder)
  if (DESKTOP !== "windows") {
    say("its window is opened on Windows only")
    return { open: `flutter run -d ${DESKTOP}`, comparisons: [comparison] }
  }
  const program = join("build", "windows", "x64", "runner", "Release", "outside.exe")
  opens(join(folder, program), folder)
  return { open: program, comparisons: [comparison] }
}
