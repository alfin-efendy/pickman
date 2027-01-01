// Unused code of Rust: a crate that a manifest names and no code uses, and a file that no module
// names, fail. cargo-shear finds them and changes nothing. A finding is accepted in
// [package.metadata.cargo-shear] of the manifest, with the reason in a comment beside it.

import { readFileSync } from "node:fs"
import { dirname, join, posix, relative } from "node:path"

import { toolPath } from "../../quality/install"
import { placeIn } from "../place"
import { brokeDownReason, missingReason, start } from "../tool"
import { byTracked } from "../tracked"
import type { Finding } from "../tracked"
import type { CheckInput, CheckResult } from "../types"

export const part = "quality"

/** A file offset counts bytes. The message of unlinked files names one file on each further line. */
type Said = { code: string; message: string; file?: string; location?: { offset: number } }

/**
 * What cargo-shear only warns of and is kept: an empty file that a module names holds the place of
 * code that is to come. Every other finding fails, also the warnings, as a warning of clippy does.
 */
const KEPT = new Set(["shear/empty_files"])

/**
 * The folder of each package, by its name, from the folder of the workspace. Both come from cargo, which
 * writes them alike also where the checkout is reached through a link.
 */
function foldersOf(metadata: string): Map<string, string> {
  const { packages, workspace_root } = JSON.parse(metadata) as {
    packages: { name: string; manifest_path: string }[]
    workspace_root: string
  }
  return new Map(packages.map((one) => [one.name, relative(workspace_root, dirname(one.manifest_path))]))
}

const lineAt = (file: string, offset: number) =>
  readFileSync(file).subarray(0, offset).toString("utf8").split("\n").length

function findingsOf(root: string, said: Said, folders: Map<string, string>): Finding[] {
  if (said.code === "shear/unlinked_files") {
    const [title, ...files] = said.message.split("\n")
    const folder = folders.get(/`(.+)`/.exec(title!)![1]!)!
    return files.map((file) => ({
      file: posix.join("rust", folder.replaceAll("\\", "/"), file),
      at: "1",
      reason: "no module names this file. Name it in one, or delete it.",
    }))
  }
  const file = placeIn(root, said.file ?? "Cargo.toml", "rust")
  const at = said.location ? lineAt(join(root, file), said.location.offset) : 1
  return [{ file, at: String(at), reason: said.message }]
}

const failed = (place: string, reason: string): CheckResult => ({ failures: [{ place, reason }], notes: [] })

export function run({ root, versions }: CheckInput): CheckResult {
  const shear = toolPath("cargo-shear", versions)
  if (shear === undefined) {
    const version = versions.tools["cargo-shear"]!.version
    return failed(
      "cargo-shear",
      `cargo-shear ${version} is not installed. Run \`bun tools/quality/install.ts\`.`,
    )
  }
  const cwd = join(root, "rust")
  const metadata = start(["cargo", "metadata", "--no-deps", "--format-version", "1"], { cwd })
  if (metadata.missing) return failed("cargo", missingReason("cargo", versions.rust))
  if (metadata.code !== 0) return failed("cargo metadata", brokeDownReason("cargo metadata", metadata))
  const ran = start([shear, "--format", "json"], { cwd })
  // 0 without an error, 1 with one. Anything else, and it has not looked.
  if (ran.code !== 0 && ran.code !== 1) return failed("cargo-shear", brokeDownReason("cargo-shear", ran))
  const { findings } = JSON.parse(ran.out) as { findings: Said[] }
  const folders = foldersOf(metadata.out)
  return byTracked(
    root,
    findings.filter((said) => !KEPT.has(said.code)).flatMap((said) => findingsOf(root, said, folders)),
  )
}
