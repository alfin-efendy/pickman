// The Rust crates: in Rust the three layers are three crates, so a wrong layer shows as a dependency,
// and cargo itself says what each crate depends on. Beside that, each crate pulls in only what the
// spec names, and no component inside pickman-egui leads back to itself. What only a test needs is
// left alone, and so is the gallery.

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { against, circles } from "../layers"
import type { Unit } from "../layers"
import { placeIn } from "../place"
import { importsOfCrate } from "../rust-modules"
import { brokeDownReason, missingReason, start } from "../tool"
import { tracked } from "../tracked"
import type { CheckInput, CheckResult, Failure } from "../types"

export const part = "rust"

type Dependency = { name: string; req: string; kind: string | null; source: string | null }
type Metadata = {
  workspace_root: string
  packages: { name: string; manifest_path: string; dependencies: Dependency[] }[]
}

const KIT = ["pickman-tokens", "pickman-behavior"]

/** Each crate with its layer and what it may pull into an application. */
const CRATES = new Map<string, { unit: Unit; may: string; allows: (dependency: Dependency) => boolean }>([
  ["pickman-tokens", { unit: { layer: "values" }, may: "nothing", allows: () => false }],
  [
    "pickman-behavior",
    {
      unit: { layer: "behaviour" },
      may: "only pickman-tokens",
      allows: ({ name }) => name === "pickman-tokens",
    },
  ],
  [
    "pickman-egui",
    {
      unit: { layer: "components", component: "pickman-egui" },
      may: "only pickman-tokens, pickman-behavior and egui 0.38 of crates.io",
      allows: ({ name, req, source }) =>
        KIT.includes(name) ||
        (name === "egui" && /^[\^~=]?0\.38(\.\d+)?$/.test(req) && source?.startsWith("registry+") === true),
    },
  ],
])

function dependencies(metadata: Metadata): Failure[] {
  return metadata.packages.flatMap(({ name, manifest_path, dependencies: all }) => {
    const crate = CRATES.get(name)
    if (crate === undefined) return []
    const place = `rust/${placeIn(metadata.workspace_root, manifest_path)}`
    return all
      .filter((dependency) => dependency.kind !== "dev" && !crate.allows(dependency))
      .map((dependency) => {
        const other = CRATES.get(dependency.name)
        const layers = other && against(crate.unit, other.unit)
        const what = `${name} depends on \`${dependency.name}\``
        const reason = layers ? `: ${layers}` : ` ${dependency.req}, and it may pull in ${crate.may}`
        return { place, reason: `${what}${reason}` }
      })
  })
}

export function run(input: CheckInput): CheckResult {
  const where = join(input.root, "rust")
  // Without the crates of others, cargo needs neither the network nor the lock file.
  const ran = start(["cargo", "metadata", "--format-version", "1", "--no-deps"], { cwd: where })
  if (ran.missing)
    return { failures: [{ place: "cargo", reason: missingReason("cargo", input.versions.rust) }], notes: [] }
  if (ran.code !== 0)
    return {
      failures: [{ place: "cargo metadata", reason: brokeDownReason("cargo metadata", ran) }],
      notes: [],
    }
  const metadata = JSON.parse(ran.out) as Metadata
  const notes = [...CRATES.keys()]
    .filter((name) => !metadata.packages.some((entry) => entry.name === name))
    .map((name) => `the workspace holds no ${name} to look at`)

  const sources = "rust/crates/egui/src/"
  const files = tracked(input.root)
    .filter((path) => path.startsWith(sources) && path.endsWith(".rs"))
    .filter((path) => existsSync(join(input.root, ...path.split("/"))))
    .map((path) => ({
      file: path,
      module: path.slice(sources.length),
      source: readFileSync(join(input.root, ...path.split("/")), "utf8"),
    }))
  return { failures: [...dependencies(metadata), ...circles(importsOfCrate(files))], notes }
}
