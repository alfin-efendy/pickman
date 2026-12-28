import { describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const ROOT = join(import.meta.dir, "..", "..")
const FOLDER = join(ROOT, ".github", "workflows")

type Step = { name?: string; uses?: string; if?: string; run?: string; with?: Record<string, unknown> }
type Job = {
  "runs-on"?: string
  "timeout-minutes"?: unknown
  env?: Record<string, unknown>
  steps?: Step[]
}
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

describe("the disk of the check on Linux", () => {
  const steps = () => stepsOf("check.yml")
  const place = (inIt: RegExp) => steps().findIndex(({ run = "" }) => inIt.test(run))
  const check = () => place(/^bun run check/m)

  test("is read before the check, and after it also when it failed", () => {
    expect(steps()[check() - 1]).toMatchObject({ run: "df -h" })
    expect(steps().at(-1)).toMatchObject({ if: "always()", run: "df -h" })
  })

  test("loses the large tools of the image that no check uses, before anything is installed", () => {
    const taken = place(/^sudo rm -rf /m)
    expect(taken).toBeGreaterThan(-1)
    expect(taken).toBeLessThan(place(/setup-linux.sh/))
    for (const folder of ["lib/android", "share/dotnet", ".ghcup", "share/swift", "CodeQL"])
      expect(steps()[taken]?.run).toContain(folder)
  })

  test("holds a build of Rust without what only a debugger and the next build read", () => {
    expect(jobs.find(([name]) => name === "check.yml: check")?.[1].env).toEqual({
      CARGO_PROFILE_DEV_DEBUG: 0,
      CARGO_INCREMENTAL: 0,
    })
  })
})

describe("the libraries that the browsers need on Linux", () => {
  test("are asked for in the one run of the set-up, so that no browser is started without them", () => {
    const calls = shellOf("check.yml").match(/setup-linux.sh.*/g)
    expect(calls).toEqual(["setup-linux.sh --with-libraries"])
  })
})

describe("the Node that the image of a runner brings along", () => {
  /** The place of the step that takes it away, among the steps of check.yml. */
  const step = () => stepsOf("check.yml").findIndex(({ run = "" }) => run.includes('sudo rm -f "$node"'))

  test("is taken away before the check, because Bun would start its tools with that Node", () => {
    const check = stepsOf("check.yml").findIndex(({ run = "" }) => /^bun run check/m.test(run))
    expect(step()).toBeGreaterThan(-1)
    expect(step()).toBeLessThan(check)
  })

  /** Runs that step where linux-env.sh sets a PATH of two folders, each with a `node`, and of no other. */
  const take = (sudo: string) => {
    const where = mkdtempSync(join(tmpdir(), "pickman-node-"))
    try {
      const script = (folder: string, name: string, text: string) => {
        mkdirSync(join(where, folder), { recursive: true })
        writeFileSync(join(where, folder, name), `${text}\n`, { mode: 0o755 })
      }
      for (const folder of ["first", "second"]) script(folder, "node", "#!/bin/sh")
      script("first", "sudo", `#!/bin/sh\n${sudo}`)
      script("tools/pictures", "linux-env.sh", `export PATH="${where}/first:${where}/second"`)
      // As GitHub starts a step with `shell: bash`.
      const ran = Bun.spawnSync(
        ["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", stepsOf("check.yml")[step()]?.run ?? ""],
        { cwd: where },
      )
      const left = ["first", "second"].filter((folder) => existsSync(join(where, folder, "node")))
      return { code: ran.exitCode, left, text: `${ran.stdout}${ran.stderr}` }
    } finally {
      rmSync(where, { recursive: true, force: true })
    }
  }
  // The step belongs to the runner with Linux, and the `bash` of Windows may be the one of WSL.
  const onLinux = test.skipIf(process.platform !== "linux")

  onLinux("is found in every folder of the PATH that the check gets", () => {
    expect(take('PATH=/usr/bin:/bin exec "$@"')).toEqual({ code: 0, left: [], text: "" })
  })

  onLinux("ends the run with a word that says so when one is left", () => {
    const { code, text } = take("exit 1")
    expect(code).toBe(1)
    expect(text).toContain("Node is still on the PATH")
  })
})
