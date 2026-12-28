// Whether a component is complete on a platform that its contract names: its code, its passing cases, its
// page in the gallery with the fixtures that stand there, and its page in the documentation. Where a
// contract names a reason instead, git tracks no file of it, neither in the kit nor in the gallery.
//
// The three platforms list the same cases, because the list of each has to be that of the contract.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join } from "node:path"

import { componentNamed, type Component } from "../contracts/names"
import { isBuilt, type Contract, type Example, type Gallery, type Platform } from "../contracts/types"
import { LANGUAGES } from "../generate/docs/examples"
import { folderOf } from "../generate/look/flutter/dart"
import { fixtureName } from "../generate/look/egui/mounts"
import { isGenerated, tracked } from "./tracked"
import type { CheckInput, CheckResult, Failure } from "./types"

/** Where the pieces of a component stand on a platform, from the root of the repository. */
type Places = {
  /** How the platform is called in a sentence. */
  on: string
  code: (component: Component) => string
  /** The folder of its other files in the kit. */
  folder: (component: Component) => string
  /** What the file of the code holds when the component is there, by the name of what is placed. */
  holds: (name: string) => RegExp
  /** The file of a fixture, beside the first example. */
  fixture: (name: string) => string
  /** The folder of the package that holds a copy of the documentation page. */
  docs: string
}

const PLACES: Record<Platform, Places> = {
  web: {
    on: "on the web",
    code: ({ file }) => `web/svelte/src/${file}/index.ts`,
    folder: ({ file }) => `web/svelte/src/${file}`,
    // A list of several names may stand in several lines. A type is no component.
    holds: (name) =>
      new RegExp(`^export\\b(?! type\\b)(?:[^"{\\n]*| \\{[^}]*)(?<!\\btype )\\b${name}\\b`, "m"),
    fixture: (name) => `${name}.svelte`,
    docs: "web/svelte/docs",
  },
  flutter: {
    on: "in Flutter",
    code: ({ name }) => `flutter/pickman/lib/src/${folderOf(name)}/${folderOf(name)}.dart`,
    folder: ({ name }) => `flutter/pickman/lib/src/${folderOf(name)}`,
    holds: (name) => new RegExp(`^class Pm${name}\\b`, "m"),
    fixture: (name) => `${name.replaceAll("-", "_")}.dart`,
    docs: "flutter/pickman/docs",
  },
  egui: {
    on: "in egui",
    code: ({ file }) => `rust/crates/egui/src/components/${file.replaceAll("-", "_")}.rs`,
    folder: ({ file }) => `rust/crates/egui/src/components/${file.replaceAll("-", "_")}`,
    holds: (name) => new RegExp(`^pub struct ${name}\\b`, "m"),
    fixture: (name) => `${fixtureName(name)}.rs`,
    docs: "rust/crates/egui/docs",
  },
}

type CaseRecord = { name: string; result: "passed" | "failed" | "left out" }

/** What is wrong with the cases of a component. The checks of the cases say why one has failed. */
function casesIn(contract: Contract, platform: Platform, ran: CaseRecord[]): string[] {
  const isHere = ({ only }: { only?: Platform[] }) => only?.includes(platform) ?? true
  const here = contract.cases.filter(isHere).map(({ it }) => it)
  if (here.length === 0) return ["its contract has no case for this platform"]
  const resultOf = (name: string) => ran.find((one) => one.name === name)?.result
  const hasPassed = here.some((name) => resultOf(name) === "passed")
  return [
    ...(hasPassed ? [] : ["no case has passed"]),
    // Without any that has passed, the runner did not get there, and one line says enough.
    ...here
      .filter((name) => hasPassed && resultOf(name) === undefined)
      .map((name) => `the case "${name}" did not run`),
    ...here
      .filter((name) => resultOf(name) === "left out")
      .map((name) => `the case "${name}" was left out, and its contract has it here`),
    ...ran
      .filter(({ name }) => !contract.cases.some(({ it }) => it === name))
      .map(({ name }) => `the case "${name}" ran, and its contract does not have it`),
  ]
}

/** The files below a folder, by their paths from the root. */
function filesBelow(root: string, folder: string): string[] {
  const at = join(root, folder)
  if (!existsSync(at)) return []
  return readdirSync(at, { recursive: true, encoding: "utf8" })
    .filter((path) => statSync(join(at, path)).isFile())
    .map((path) => `${folder}/${path.replaceAll("\\", "/")}`)
    .sort()
}

/**
 * What git tracks of a component whose contract gives a reason why it is not on this platform: any file of it
 * in the kit or in the gallery. Outside of a checkout every file counts.
 */
function leftOf(component: Component, platform: Platform, root: string): string[] {
  const { code, folder } = PLACES[platform]
  const main = code(component)
  const folders = [folder(component), dirname(LANGUAGES[platform].file(component.file))]
  const files = [
    ...(existsSync(join(root, main)) ? [main] : []),
    ...folders.flatMap((one) => filesBelow(root, one)),
  ]
  if (files.length === 0 || !existsSync(join(root, ".git"))) return [...new Set(files)]
  const ours = new Set(tracked(root))
  return [...new Set(files)].filter((path) => ours.has(path))
}

function missingOf(contract: Contract, platform: Platform, root: string): Failure[] {
  const component = componentNamed(contract.name)
  // What is no component of the kit is said by the part design.
  if (!component) return []
  const places = PLACES[platform]
  const { file } = component
  const at = (path: string) => join(root, ...path.split("/"))
  const isThere = (path: string) => existsSync(at(path))
  const load = <Content>(path: string): Content | undefined =>
    isThere(path) ? (JSON.parse(readFileSync(at(path), "utf8")) as Content) : undefined

  const failures: Failure[] = []
  const fail = (place: string, reason: string) =>
    failures.push({ place, reason: `${contract.name} ${places.on}: ${reason}` })

  const code = places.code(component)
  if (!isBuilt(contract, platform)) {
    for (const path of leftOf(component, platform, root)) {
      const rest = isGenerated(root, path) ? ". `bun run generate` does not take it away, so delete it" : ""
      fail(path, `this is here, and its contract says "${contract.platforms[platform]}"${rest}`)
    }
    return failures
  }
  // An application calls a Toast, and places a Toaster.
  const placed = component.called ? `${contract.name}er` : contract.name
  if (!isThere(code) || !places.holds(placed).test(readFileSync(at(code), "utf8")))
    fail(code, "its code is missing")

  const record = load<{ cases: CaseRecord[] }>(`build/cases/${platform}/${file}.json`)
  for (const reason of casesIn(contract, platform, record?.cases ?? []))
    fail(`design/components/${file}.json`, reason)

  const example = LANGUAGES[platform].file(file)
  if (!isThere(example)) fail(example, "its gallery page is missing")
  const isHere = ({ only }: Pick<Example, "only">) => only?.includes(platform) ?? true
  const examples = load<Gallery>(`design/gallery/${file}.json`)?.examples.filter(isHere) ?? []
  if (examples.length === 0) fail(`design/gallery/${file}.json`, "its gallery page has no examples")
  const scenes = [...contract.cases.filter(isHere), ...examples]
  const fixtures = new Set(scenes.flatMap(({ fixture }) => fixture ?? []))
  for (const name of fixtures) {
    const path = `${example.slice(0, example.lastIndexOf("/"))}/${places.fixture(name)}`
    if (!isThere(path)) fail(path, `the fixture ${name} of its gallery page is missing`)
  }

  for (const page of [`docs/components/${file}.md`, `${places.docs}/${file}.md`])
    if (!isThere(page)) fail(page, "its documentation page is missing")
  return failures
}

export function coverageOn(platform: Platform, { root }: CheckInput): CheckResult {
  const folder = join(root, "design", "components")
  const files = existsSync(folder) ? readdirSync(folder).sort() : []
  const failures = files
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(join(folder, name), "utf8")) as Contract)
    .flatMap((contract) => missingOf(contract, platform, root))
  return { failures, notes: [] }
}
