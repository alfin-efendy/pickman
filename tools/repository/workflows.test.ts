import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const FOLDER = join(ROOT, ".github", "workflows")

type Step = { name?: string; uses?: string; if?: string; run?: string; with?: Record<string, unknown> }
type Job = { "runs-on"?: string; "timeout-minutes"?: unknown; steps?: Step[] }
type Workflow = {
  name?: string
  on?: Record<string, unknown>
  permissions?: unknown
  concurrency?: { group?: string; "cancel-in-progress"?: unknown }
  jobs?: Record<string, Job>
}

const files = existsSync(FOLDER) ? readdirSync(FOLDER).sort() : []
const texts = files.map((file) => [file, readFileSync(join(FOLDER, file), "utf8")] as const)
const workflows = texts.map(([file, text]) => [file, Bun.YAML.parse(text) as Workflow] as const)
const jobs = workflows.flatMap(([file, { jobs = {} }]) =>
  Object.entries(jobs).map(([name, job]) => [`${file}: ${name}`, job] as const),
)
const stepsOf = (file: string): Step[] =>
  Object.values(workflows.find(([name]) => name === file)?.[1].jobs ?? {}).flatMap(({ steps = [] }) => steps)
/** What the shell of a workflow is told, without the comments in it. */
const shellOf = (file: string) =>
  stepsOf(file)
    .map(({ run = "" }) => run.replaceAll(/^\s*#.*$/gm, ""))
    .join("\n")

/** What GitHub makes of `${{ github.a || github.b }}`: the first of them that holds something. */
const evaluate = (text: string, github: Record<string, string>) =>
  text.replaceAll(/\$\{\{(.+?)\}\}/g, (_, inside: string) => {
    const names = inside.split("||").map((name) => name.trim())
    for (const name of names) {
      const known = /^github\.(\w+)$/.exec(name)?.[1]
      if (known === undefined || !(known in github)) throw new Error(`this test cannot read ${name}`)
      if (github[known] !== "") return github[known] as string
    }
    return ""
  })

describe("the workflows of GitHub", () => {
  test("are the three of the kit, each called as its file", () => {
    expect(workflows.map(([file, { name }]) => [file, name])).toEqual([
      ["check.yml", "check"],
      ["ios.yml", "ios"],
      ["pictures-egui.yml", "pictures-egui"],
    ])
  })

  test("start for a pull request, for main and by hand, and for no push to another branch", () => {
    expect(Object.fromEntries(workflows.map(([file, { on }]) => [file, on]))).toEqual({
      "check.yml": { pull_request: null, push: { branches: ["main"] } },
      "ios.yml": { workflow_dispatch: null },
      "pictures-egui.yml": { push: { branches: ["main"] } },
    })
  })

  test("a newer run of a branch cancels the older one, and no run of another branch or workflow", () => {
    const run = (workflow: string, ref: string, runId: string) => ({ workflow, ref, run_id: runId })
    const pull = "refs/pull/1/merge"
    expect(workflows.length).toBeGreaterThan(0)
    for (const [file, { concurrency }] of workflows) {
      const group = (github: Record<string, string>) => evaluate(concurrency?.group ?? "", github)
      const first = group(run("check", pull, "1"))
      expect({ file, cancels: concurrency?.["cancel-in-progress"] }).toEqual({ file, cancels: true })
      expect({ file, group: group(run("check", pull, "2")) }).toEqual({ file, group: first })
      expect(group(run("check", "refs/pull/2/merge", "2"))).not.toBe(first)
      expect(group(run("check", "refs/heads/main", "2"))).not.toBe(first)
      expect(group(run("ios", pull, "2"))).not.toBe(first)
    }
  })

  test("each job ends after a time limit, before it has eaten a sixth of the free allowance of a month", () => {
    /** The minutes of a month that $12 pay for, when all of them go to one system. */
    const allowance = { ubuntu: 2000, windows: 1200, macos: 193 }
    expect(jobs.length).toBeGreaterThan(0)
    for (const [job, { "runs-on": system = "", "timeout-minutes": limit }] of jobs) {
      const month = allowance[system.split("-")[0] as keyof typeof allowance]
      const limited = typeof limit === "number" && limit > 0 && limit <= month / 6
      expect({ job, limited }).toEqual({ job, limited: true })
    }
  })

  test("read the repository, write nothing and need no secret", () => {
    expect(texts.length).toBeGreaterThan(0)
    for (const [file, { permissions, jobs = {} }] of workflows) {
      expect({ file, permissions }).toEqual({ file, permissions: { contents: "read" } })
      expect(Object.values(jobs).filter((job) => "permissions" in job)).toEqual([])
    }
    for (const [file, text] of texts)
      expect({ file, secret: /secrets\b/.test(text) }).toEqual({ file, secret: false })
  })
})

describe("the versions in the workflows of GitHub", () => {
  /** A step of an action, pinned to one commit, because a tag can be moved to another one. */
  const PINNED = /^actions\/[\w-]+@[0-9a-f]{40}$/
  /** The systems of GitHub. Ubuntu is the one of my-ubuntu, where the accepted pictures are made. */
  const SYSTEMS = ["ubuntu-24.04", "windows-2025", "macos-26"]

  test("none stands there: every tool gets its version from versions.json", () => {
    expect(workflows.length).toBeGreaterThan(0)
    for (const [file, workflow] of workflows) {
      // The comments are gone here, the actions and the systems have a test of their own.
      const rest = JSON.stringify(workflow, (key, value: unknown) =>
        ["uses", "runs-on", "timeout-minutes", "retention-days"].includes(key) ? undefined : value,
      )
      expect({
        file,
        versions: rest.match(/\bv?\d+(?:\.\d+)+\b|@v?\d+|\blatest\b|\bstable\b/g) ?? [],
      }).toEqual({
        file,
        versions: [],
      })
    }
  })

  test("each tool that a workflow installs is asked for by its name in versions.json", () => {
    const asked = (file: string) =>
      [...shellOf(file).matchAll(/jq -r \.(\w+) versions\.json/g)].map(([, tool]) => tool).sort()
    // On Linux, setup-linux.sh reads the versions of Bun, Flutter and the browsers.
    expect(shellOf("check.yml")).toContain("bash tools/pictures/setup-linux.sh")
    expect(asked("check.yml")).toEqual(["rust"])
    expect(asked("pictures-egui.yml")).toEqual(["bun", "rust"])
    expect(asked("ios.yml")).toEqual(["flutter"])
  })

  test("an action stands there by its commit, and a system by its version", () => {
    const steps = jobs.flatMap(([, { steps = [] }]) => steps)
    const used = steps.flatMap(({ uses }) => (uses === undefined ? [] : [uses]))
    expect(used.length).toBeGreaterThan(0)
    expect(used.filter((action) => !PINNED.test(action))).toEqual([])
    for (const [job, { "runs-on": system = "" }] of jobs)
      expect({ job, known: SYSTEMS.includes(system) }).toEqual({ job, known: true })
  })
})

describe("what the workflows of GitHub run", () => {
  test("is the check that a person runs, after a frozen install", () => {
    for (const [file, command] of [
      ["check.yml", "bun run check"],
      ["pictures-egui.yml", "bun run check rust"],
    ] as const) {
      const lines = shellOf(file)
        .split("\n")
        .map((line) => line.trim())
      expect({ file, install: lines.indexOf("bun install --frozen-lockfile") }).not.toEqual({
        file,
        install: -1,
      })
      expect(lines.indexOf(command)).toBeGreaterThan(lines.indexOf("bun install --frozen-lockfile"))
      // With this variable Bun writes the names of the test files in another way than the check reads them.
      const unset = lines.indexOf("unset GITHUB_ACTIONS")
      expect({ file, unset: unset > -1 && unset < lines.indexOf(command) }).toEqual({ file, unset: true })
    }
  })

  test("is every case of Flutter on an iPhone", () => {
    expect(shellOf("ios.yml")).toContain("flutter test integration_test -d ")
  })

  test("offers the new picture, the accepted one and the difference when a run fails", () => {
    for (const file of ["check.yml", "pictures-egui.yml"]) {
      const steps = stepsOf(file)
      const check = steps.findIndex(({ run = "" }) => /^bun run check/m.test(run))
      const offers = steps.findIndex(({ uses = "" }) => uses.startsWith("actions/upload-artifact@"))
      expect(check).toBeGreaterThan(-1)
      expect(offers).toBeGreaterThan(check)
      expect(steps[offers]).toMatchObject({ if: "failure()", with: { path: "build/pictures/" } })
    }
  })
})
