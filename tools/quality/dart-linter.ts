// dart_code_linter, which the two gates for Dart ask. It is a development dependency of the two
// Flutter packages, and reads every folder of product code at once, so that a use in one of them of
// what stands in another is seen.

import { existsSync, readFileSync, realpathSync } from "node:fs"
import { join } from "node:path"

import { flutterPackages } from "../check/packages"
import { brokeDownReason, missingReason, start } from "../check/tool"
import type { CheckInput, CheckResult, Failure } from "../check/types"
import { productCode } from "./product"

const TOOL = "dart_code_linter"

/** The folder that is given to the tool for a file: its `lib`, or else the folder it stands in. */
const folderOf = (file: string) => /^(.*?\/lib)\//.exec(file)?.[1] ?? file.slice(0, file.lastIndexOf("/"))

type Linter = {
  /** The Dart files of the product code, by their paths from the root. */
  files: string[]
  /** What one command of the tool says of their folders, from its JSON, or undefined when it finds nothing. */
  ask: <T>(command: string) => T | undefined
  /** What a Dart script of this folder, run with the packages of the tool, says of these lines of input. */
  script: <T>(name: string, input: string[]) => T
}

/**
 * Runs a gate that asks dart_code_linter, and turns whatever keeps the tool from answering into one
 * failure: without Flutter, without the tool, or with a tool that breaks down.
 */
export function withDartLinter(input: CheckInput, gate: (linter: Linter) => Failure[]): CheckResult {
  const files = productCode(input.root, [".dart"])
  if (files.length === 0) return { failures: [], notes: ["no Dart file in the product code"] }
  const fail = (reason: string) => ({ failures: [{ place: TOOL, reason }], notes: [] })

  const packages = flutterPackages(input.root)
  const home = packages.find((unit) => {
    const manifest = join(input.root, unit, "pubspec.yaml")
    return existsSync(manifest) && readFileSync(manifest, "utf8").includes(TOOL)
  })
  if (home === undefined) return fail(`no package below flutter/ has ${TOOL} as a development dependency`)
  // The tool resolves the links of a path, as the temporary folder of macOS is one.
  const root = realpathSync(input.root)
  // Without its packages, a file of Flutter would say nothing of what it uses.
  for (const unit of packages) {
    const ran = start(["flutter", "pub", "get"], { cwd: join(root, unit) })
    if (ran.missing) return fail(missingReason("Flutter", input.versions.flutter))
    if (ran.code !== 0) return fail(brokeDownReason(`flutter pub get in ${unit}`, ran))
  }

  const folders = [...new Set(files.map(folderOf))]
  const ask = <T>(command: string): T | undefined => {
    const ran = start(
      [
        "dart",
        "run",
        `${TOOL}:metrics`,
        ...command.split(" "),
        "--reporter=json",
        `--root-folder=${root}`,
      ].concat(folders),
      { cwd: join(root, home) },
    )
    // The JSON is one line, behind what the tool says of its progress. It ends with 1 for a finding. A gate
    // that finds nothing writes no JSON, and says only that its analysis is completed.
    const json = /\{"formatVersion".*/.exec(ran.out)?.[0]
    if (json !== undefined && (ran.code === 0 || ran.code === 1)) return JSON.parse(json) as T
    if (ran.code === 0 && ran.out.includes("Analysis is completed")) return undefined
    throw new Error(brokeDownReason(`${TOOL} ${command}`, ran))
  }
  const script = <T>(name: string, input: string[]): T => {
    const packagesFile = join(root, home, ".dart_tool", "package_config.json")
    const ran = start(["dart", `--packages=${packagesFile}`, join(import.meta.dir, name)], {
      cwd: root,
      input: input.join("\n"),
    })
    const json = /^\{.*\}$/m.exec(ran.out)?.[0]
    if (ran.code !== 0 || json === undefined) throw new Error(brokeDownReason(name, ran))
    return JSON.parse(json) as T
  }
  try {
    return { failures: gate({ files, ask, script }), notes: [] }
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
}
