// A copy of the repository with one fault in it, for the tests of `bun run check`.
// The command is proven where it runs: in a checkout of its own, never in this one.
//
// A copy holds the entrance, the checks of the parts a test asks for, and nothing else, so that
// `bun test` inside a copy cannot start `bun run check` again. Files ending in `.test.ts` stay
// out for the same reason.

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join } from "node:path"

export const ROOT = join(import.meta.dir, "..", "..")

export type SandboxOptions = {
  /** Folders of the repository to copy, such as `design` or `rust`. */
  folders?: string[]
  /** Files of the repository to copy beside package.json, bunfig.toml and versions.json. */
  files?: string[]
  /** Files to write into the copy afterwards, by their path, with their whole content. */
  write?: Record<string, string>
  /** Which checks of `tools/check/checks/` to copy. All of them when the list is missing. */
  checks?: string[]
  /** A git repository, because the format checks look only at files that git tracks. */
  git?: boolean
  /**
   * Keep the `.test.ts` files, for a check that reads what a test uses. Such a copy runs nothing but
   * the check it was made for.
   */
  tests?: boolean
  /** Reach the installed development tools of this checkout, without installing them again. */
  modules?: boolean
  /** How the name of the folder begins, for a test that wants a space in the path. */
  name?: string
}

const places: string[] = []

/** Removes every copy a test made. Call it from afterEach. */
export function removeSandboxes(): void {
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
}

const copy = (from: string, to: string, tests = false) => {
  mkdirSync(dirname(to), { recursive: true })
  cpSync(from, to, {
    recursive: true,
    // The links below node_modules of a package would lead back into this checkout.
    filter: (source) => (tests ? basename(source) !== "node_modules" : !source.endsWith(".test.ts")),
  })
}

export function sandbox(options: SandboxOptions = {}): string {
  // The temporary folder of macOS is a link, and a command in the copy names the place that it leads to.
  const place = mkdtempSync(join(realpathSync(tmpdir()), options.name ?? "pickman-check-"))
  places.push(place)

  // The settings of the repository, so that a tool in a copy reads what it reads here. Not
  // .prettierignore: a copy proves that the check leaves design/ and docs/ out by itself.
  for (const file of [
    "package.json",
    "bunfig.toml",
    "versions.json",
    ".prettierrc.json",
    "tsconfig.json",
    ...(options.files ?? []),
  ]) {
    copy(join(ROOT, file), join(place, file))
  }
  // The whole of tools/, because a check may read the generator, and without its tests, so that
  // `bun test` in a copy can never start `bun run check` again.
  copy(join(ROOT, "tools"), join(place, "tools"), options.tests)
  if (options.checks) {
    rmSync(join(place, "tools", "check", "checks"), { recursive: true, force: true })
    for (const name of options.checks) {
      copy(join(ROOT, "tools", "check", "checks", name), join(place, "tools", "check", "checks", name))
    }
  }
  for (const folder of options.folders ?? []) copy(join(ROOT, folder), join(place, folder), options.tests)
  for (const [path, content] of Object.entries(options.write ?? {})) {
    const file = join(place, ...path.split("/"))
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
  }
  // git comes before the installed packages: the junction below holds thousands of files, and
  // `git add -A` would walk every one of them.
  if (options.git) {
    const git = (...args: string[]) =>
      Bun.spawnSync(["git", ...args], { cwd: place, stdout: "pipe", stderr: "pipe" })
    git("init", "-q", "-b", "trial")
    git("config", "core.autocrlf", "false")
    git("config", "user.email", "trial@example.invalid")
    git("config", "user.name", "Trial")
    writeFileSync(join(place, ".git", "info", "exclude"), "node_modules/\n")
    git("add", "-A")
  }
  if (options.modules !== false) {
    symlinkSync(join(ROOT, "node_modules"), join(place, "node_modules"), "junction")
  }
  return place
}

export type Ran = { code: number | null; out: string; err: string; text: string }

/** `bun run check` in a copy, with the arguments a test gives. */
export function runCheck(place: string, ...args: string[]): Ran {
  return runIn(place, ["bun", "run", "check", ...args])
}

/** `bun run check` in a copy, on a machine whose environment a test changed. */
export function runCheckWith(place: string, env: Record<string, string>, ...args: string[]): Ran {
  return runIn(place, ["bun", "run", "check", ...args], env)
}

/** What a tool said, as text: for the code that reads it, tried with the words of another system. */
export const said = (code: number, text: string) => ({ code, out: text, err: "", text, missing: false })

/** The folders of the PATH, as this machine writes them. */
const pathEntries = (): string[] =>
  (process.env["PATH"] ?? "").split(process.platform === "win32" ? ";" : ":")

/** The names a tool goes by: on Windows, Flutter is flutter.bat. */
const names = (tool: string) =>
  process.platform === "win32" ? [`${tool}.bat`, `${tool}.exe`, `${tool}.cmd`] : [tool]

/** Whether a tool stands on the PATH of this machine. */
export function onPath(tool: string): boolean {
  return pathEntries().some((folder) =>
    names(tool).some((name) => folder !== "" && existsSync(join(folder, name))),
  )
}

/**
 * An environment whose PATH no longer finds that tool: every folder that holds it is dropped.
 * It is how a machine without Flutter looks, arranged for one command.
 */
export function pathWithout(tool: string): Record<string, string> {
  const kept = pathEntries().filter(
    (folder) => folder === "" || !names(tool).some((name) => existsSync(join(folder, name))),
  )
  const separator = process.platform === "win32" ? ";" : ":"
  // Windows writes the variable as Path; a spawn must not be given the old one under another name.
  const env: Record<string, string> = {}
  for (const key of Object.keys(process.env)) if (!/^path$/i.test(key)) env[key] = process.env[key] as string
  env["PATH"] = kept.join(separator)
  return env
}

/** A command in a copy. The environment is given whole, so a test can take a tool off the PATH. */
export function runIn(place: string, command: string[], env?: Record<string, string>): Ran {
  const result = Bun.spawnSync(command, {
    cwd: place,
    stdout: "pipe",
    stderr: "pipe",
    env: env ?? (process.env as Record<string, string>),
  })
  const decode = new TextDecoder()
  const out = decode.decode(result.stdout)
  const err = decode.decode(result.stderr)
  return { code: result.exitCode, out, err, text: out + err }
}

/**
 * A Cargo workspace of one crate, for the copies that prove the Rust checks. The crates of the
 * repository would pull 432 of their own and build for minutes; this one builds in seconds, and
 * the real workspace is checked by `bun run check rust` itself.
 */
export function trialRust(source: string, options: { test?: string } = {}): Record<string, string> {
  // The lints of the repository, so that a copy refuses what the kit refuses.
  const lints = readFileSync(join(ROOT, "rust", "Cargo.toml"), "utf8")
    .split(/^(?=\[)/m)
    .filter((table) => table.startsWith("[workspace.lints."))
    .join("")
  return {
    "rust/Cargo.toml": [
      "[workspace]",
      'members = ["crates/trial"]',
      'resolver = "3"',
      "",
      "[workspace.package]",
      'version = "0.0.0"',
      'edition = "2024"',
      'rust-version = "1.95"',
      "publish = false",
      "",
      lints,
    ].join("\n"),
    "rust/rustfmt.toml": readFileSync(join(ROOT, "rust", "rustfmt.toml"), "utf8"),
    "rust/clippy.toml": readFileSync(join(ROOT, "rust", "clippy.toml"), "utf8"),
    "rust/crates/trial/Cargo.toml": [
      "[package]",
      'name = "trial"',
      "version.workspace = true",
      "edition.workspace = true",
      "rust-version.workspace = true",
      "publish.workspace = true",
      "",
      "[lints]",
      "workspace = true",
      "",
    ].join("\n"),
    "rust/crates/trial/src/lib.rs": source,
    ...(options.test === undefined ? {} : { "rust/crates/trial/tests/it/main.rs": options.test }),
  }
}

/**
 * A Flutter package of one file, for the copies that prove the Flutter checks. The packages of the
 * repository would be resolved and built for a minute each; this one needs the Flutter SDK alone,
 * and the real packages are checked by `bun run check flutter` itself.
 */
export function trialFlutter(source: string, options: { test?: string } = {}): Record<string, string> {
  return {
    "flutter/trial/pubspec.yaml": [
      "name: trial",
      "description: A package that stands in for the kit while a check is proven.",
      "version: 0.0.0",
      "publish_to: none",
      "",
      "environment:",
      "  sdk: ^3.14.0",
      '  flutter: ">=3.50.0"',
      "",
      "dependencies:",
      "  flutter:",
      "    sdk: flutter",
      "",
      "dev_dependencies:",
      "  flutter_test:",
      "    sdk: flutter",
      "",
    ].join("\n"),
    "flutter/trial/lib/trial.dart": source,
    ...(options.test === undefined ? {} : { "flutter/trial/test/trial_test.dart": options.test }),
  }
}

/** A check file as text, for a copy that proves the entrance rather than a real tool. */
export function trialCheck(part: string, body: string, options: { async?: boolean } = {}): string {
  return [
    'import type { CheckInput, CheckResult } from "../types"',
    "",
    `export const part = "${part}"`,
    "",
    `export ${options.async ? "async " : ""}function run(input: CheckInput)${
      options.async ? ": Promise<CheckResult>" : ": CheckResult"
    } {`,
    "  void input",
    `  ${body}`,
    "}",
    "",
  ].join("\n")
}
