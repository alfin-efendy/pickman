// The Flutter application: what `flutter create` makes, with Material in it, and the kit beside that.

import { cpSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"

import { opens, step, write } from "./job"
import type { Built, Job } from "./job"
import { fromPub } from "./lists"
import type { Comparison } from "./lists"
import type { Source } from "./source"

/** What this system is called for `flutter create` and `flutter build`. */
const DESKTOP = { win32: "windows", darwin: "macos" }[process.platform as string] ?? "linux"

const ASKS = "dependencies:\n  flutter:\n    sdk: flutter\n"

/** What a `pubspec.yaml` writes behind `pickman`. The analyzer wants a path with slashes, on Windows too. */
const kit = ({ root, git }: Source) =>
  git
    ? { git: { url: git.url, ref: git.tag, path: "flutter/pickman" } }
    : { path: join(root, "flutter", "pickman").replaceAll("\\", "/") }

function list(place: string): string[] {
  step(["flutter", "pub", "get"], place)
  return fromPub(step(["flutter", "pub", "deps", "--json"], place))
}

/**
 * What the kit brings to a package that has nothing but the Flutter SDK. What `flutter create` gives an
 * application, such as Material, does not show in its list when the kit asks for it too.
 */
export function alone(source: Source, folder: string): Comparison {
  const pubspec = readFileSync(join(source.root, "flutter", "pickman", "pubspec.yaml"), "utf8")
  const { environment } = Bun.YAML.parse(pubspec) as { environment: object }
  const listOf = (name: string, needs: object) => {
    const place = `${folder} ${name}`
    const dependencies = { flutter: { sdk: "flutter" }, ...needs }
    // JSON is YAML too.
    write(place, "pubspec.yaml", JSON.stringify({ name: "outside", environment, dependencies }))
    return list(place)
  }
  return {
    what: "a package that has only the Flutter SDK",
    without: listOf("with nothing", {}),
    with: listOf("with the kit alone", { pickman: kit(source) }),
    adds: [`pickman ${source.version}`],
  }
}

export function flutter({ source, sources, folder, say }: Job): Built {
  const create = (place: string) =>
    step(
      ["flutter", "create", "--no-pub", "--platforms", DESKTOP, "--project-name", "outside", place],
      source.root,
    )

  say(`installs, reads the types, presses the Button, and builds for ${DESKTOP}`)
  const bare = `${folder} without the kit`
  create(folder)
  create(bare)
  // They belong to the application that Flutter made up.
  rmSync(join(folder, "test"), { recursive: true })
  rmSync(join(folder, "lib"), { recursive: true })
  cpSync(sources, folder, { recursive: true })

  const manifest = readFileSync(join(folder, "pubspec.yaml"), "utf8").replaceAll("\r\n", "\n")
  if (!manifest.includes(ASKS))
    throw new Error("the pubspec.yaml of `flutter create` has no place for the kit")
  const line = `  pickman: ${JSON.stringify(kit(source))}\n`
  write(
    folder,
    "pubspec.yaml",
    manifest.replace(ASKS, () => ASKS + line),
  )

  const comparisons = [
    {
      what: "the application",
      without: list(bare),
      with: list(folder),
      adds: [`pickman ${source.version}`],
    },
    alone(source, folder),
  ]
  step(["flutter", "analyze"], folder)
  step(["flutter", "test"], folder)
  step(["flutter", "build", DESKTOP], folder)
  if (DESKTOP !== "windows") {
    say("its window is opened on Windows only")
    return { open: `flutter run -d ${DESKTOP}`, comparisons }
  }
  const program = join("build", "windows", "x64", "runner", "Release", "outside.exe")
  opens(join(folder, program), folder)
  return { open: program, comparisons }
}
