import { afterAll, describe, expect, test } from "bun:test"
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { joinRecords } from "../check/join"
import { testNeeding } from "../check/needs"
import { onPath } from "../check/sandbox"
import { readVersions } from "../check/versions"
import { readChecks, readJobs, REST } from "../ci/jobs"
import { plan, planSecurity } from "../ci/plan"

const ROOT = join(import.meta.dir, "..", "..")
const FOLDER = join(ROOT, ".github", "workflows")

type Step = {
  name?: string
  id?: string
  uses?: string
  if?: string
  run?: string
  env?: Record<string, string>
  with?: Record<string, unknown>
  "timeout-minutes"?: unknown
}
type Job = {
  permissions?: Record<string, string>
  "continue-on-error"?: unknown
  name?: string
  needs?: string | string[]
  if?: string
  strategy?: { "fail-fast"?: boolean; matrix?: Record<string, unknown> }
  outputs?: Record<string, string>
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
  env?: Record<string, unknown>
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
/** What the shell of these steps is told, without the comments in it. */
const toldBy = (steps: Step[]) => steps.map(({ run = "" }) => run.replaceAll(/^\s*#.*$/gm, "")).join("\n")
const shellOf = (file: string) => toldBy(stepsOf(file))

const ci: Workflow = workflows.find(([name]) => name === "ci.yml")?.[1] ?? {}
const security: Workflow = workflows.find(([name]) => name === "security.yml")?.[1] ?? {}
const jobOf = (name: string): Job => ci.jobs?.[name] ?? {}
const steps = (job: string): Step[] => jobOf(job).steps ?? []
const place = (job: string, inIt: RegExp) => steps(job).findIndex(({ run = "" }) => inIt.test(run))

const checks = await readChecks()
const jobsOfPlan = readJobs()
/** The jobs that Plan decides on, and those among them and beside them that run a check. */
const PLANNED = Object.keys(plan({ event: "workflow_dispatch", private: true }, jobsOfPlan, checks).jobs)
const CHECKING = [...PLANNED, "gate"]
/** The step of a job that runs its checks. */
const RUNS = /bun tools\/ci\/run\.ts /
/** The jobs that install every tool, whose disk is therefore watched. */
const HEAVY = ["tools", "rust", "rest"]

/** As GitHub starts a step with `shell: bash`, in a folder that holds these files. */
function trial(script: string, files: Record<string, string>, env: Record<string, string> = {}) {
  const where = mkdtempSync(join(tmpdir(), "pickman-step-"))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(where, path)), { recursive: true })
    writeFileSync(join(where, path), text, { mode: 0o755 })
  }
  const ran = Bun.spawnSync(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
    cwd: where,
    env: { ...(process.env as Record<string, string>), RUNNER_TEMP: where, ...env },
  })
  return { where, code: ran.exitCode, out: ran.stdout.toString(), text: `${ran.stdout}${ran.stderr}` }
}
const places: string[] = []
afterAll(() => {
  for (const where of places.splice(0)) rmSync(where, { recursive: true, force: true })
})
// The steps belong to runners with a bash of their own, and the `bash` of Windows may be the one of WSL.
const withBash = test.skipIf(process.platform === "win32")
// Some of them ask jq for a version in versions.json.
const withJq = process.platform === "win32" ? test.skip : testNeeding("jq")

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
  test("are the four of the kit, each called as its file", () => {
    expect(workflows.map(([file, { name }]) => [file, name])).toEqual([
      ["ci.yml", "ci"],
      ["ios.yml", "ios"],
      ["pictures-egui.yml", "pictures-egui"],
      ["security.yml", "security"],
    ])
  })

  test("start for a pull request, for main and by hand, and for no push to another branch", () => {
    expect(Object.fromEntries(workflows.map(([file, { on }]) => [file, on]))).toEqual({
      "ci.yml": { pull_request: null, push: { branches: ["main"] }, workflow_dispatch: null },
      "ios.yml": { workflow_dispatch: null },
      "pictures-egui.yml": { push: { branches: ["main"] } },
      // Every Saturday at 01:30 UTC, for an advisory that is published about what main holds already.
      "security.yml": {
        pull_request: null,
        push: { branches: ["main"] },
        schedule: [{ cron: "30 1 * * 6" }],
        workflow_dispatch: null,
      },
    })
  })

  test("a newer run of a branch cancels the older one, and no run of another branch or workflow", () => {
    const run = (workflow: string, ref: string, runId: string) => ({
      workflow,
      ref,
      run_id: runId,
      event_name: "pull_request",
    })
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

  test("a push to main does not cancel the scan of Saturday, which reads what the push may leave out", () => {
    const group = (event_name: string) =>
      evaluate(security.concurrency?.group ?? "", {
        workflow: "security",
        ref: "refs/heads/main",
        event_name,
      })
    expect(group("schedule")).not.toBe(group("push"))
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

  test("of ci.yml, a job that runs tests may take 45 minutes, and every other 20", () => {
    const limits = Object.fromEntries(
      Object.entries(ci.jobs ?? {}).map(([name, job]) => [name, job["timeout-minutes"]]),
    )
    expect(limits).toEqual({
      plan: 20,
      static: 20,
      tools: 45,
      browser: 45,
      flutter: 45,
      rust: 45,
      pictures: 45,
      "pictures-egui": 45,
      rest: 45,
      gate: 20,
    })
  })

  // Without one, a slow mirror of the system's packages takes the 45 minutes of the job.
  test("of ci.yml, a step that installs the libraries of the browsers ends after 10 minutes at most", () => {
    const installing = Object.keys(ci.jobs ?? {}).flatMap((job) =>
      steps(job)
        .filter(({ run = "" }) => run.includes("--with-libraries"))
        .map((step) => ({ job, limit: step["timeout-minutes"] })),
    )
    expect(installing.map(({ job }) => job)).toEqual(["tools", "browser", "pictures", "rest"])
    for (const { job, limit } of installing) {
      const limited = typeof limit === "number" && limit > 0 && limit <= 10
      expect({ job, limited }).toEqual({ job, limited: true })
    }
  })

  test("read the repository, write nothing and need no secret, so that a fork gets the same jobs", () => {
    expect(texts.length).toBeGreaterThan(0)
    for (const [file, { permissions, jobs = {} }] of workflows) {
      expect({ file, permissions }).toEqual({ file, permissions: { contents: "read" } })
      // CodeQL alone writes something: what it found, for the code scanning of GitHub.
      const own = Object.entries(jobs).flatMap(([name, job]) => ("permissions" in job ? [name] : []))
      expect({ file, own }).toEqual({ file, own: file === "security.yml" ? ["codeql"] : [] })
    }
    expect(security.jobs?.["codeql"]?.permissions).toEqual({ contents: "read", "security-events": "write" })
    // The context `secrets`, or all of them handed on. A job may be called so.
    const SECRET = /\bsecrets\s*[.[]|\(\s*secrets\s*\)|\bsecrets:\s*inherit|\bvars\./
    for (const use of ["secrets.KEY", "secrets['KEY']", "toJSON(secrets)", "secrets: inherit", "vars.KEY"])
      expect(use).toMatch(SECRET)
    for (const [file, text] of texts)
      expect({ file, secret: SECRET.test(text) }).toEqual({ file, secret: false })
  })
})

describe("the versions in the workflows of GitHub", () => {
  /** A step of an action, pinned to one commit, because a tag can be moved to another one. */
  const PINNED = /^actions\/[\w-]+(\/[\w-]+)?@[0-9a-f]{40}$/
  /** The actions outside actions/, which the job CodeQL alone uses. */
  const CODEQL = /^github\/codeql-action\/(init|analyze)@[0-9a-f]{40}$/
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
      [
        ...new Set([...shellOf(file).matchAll(/jq -r \.(\w+) versions\.json/g)].map(([, tool]) => tool)),
      ].sort()
    // On Linux, setup-linux.sh reads the versions of Bun, Flutter and the browsers.
    expect(shellOf("ci.yml")).toContain("bash tools/pictures/setup-linux.sh")
    // The job on Windows installs Bun itself, as pictures-egui.yml does.
    expect(asked("ci.yml")).toEqual(["bun", "rust"])
    expect(asked("pictures-egui.yml")).toEqual(["bun", "rust"])
    expect(asked("ios.yml")).toEqual(["flutter"])
    // The scanners are asked for by scanner.sh, and Bun by setup-linux.sh.
    expect(asked("security.yml")).toEqual(["rust"])
  })

  test("an action stands there by its commit, and a system by its version", () => {
    const used = jobs.flatMap(([job, { steps = [] }]) =>
      steps.flatMap(({ uses }) => (uses === undefined ? [] : [{ job, uses }])),
    )
    expect(used.length).toBeGreaterThan(0)
    const others = used.filter(({ uses }) => !PINNED.test(uses))
    expect(others.filter(({ uses }) => !CODEQL.test(uses))).toEqual([])
    expect([...new Set(others.map(({ job }) => job))]).toEqual(["security.yml: codeql"])
    for (const [job, { "runs-on": system = "" }] of jobs)
      expect({ job, known: SYSTEMS.includes(system) }).toEqual({ job, known: true })
  })
})

describe("the jobs of ci.yml", () => {
  test("are Plan, one for each job that Plan decides on, and the gate that is called CI Gate", () => {
    expect(Object.keys(ci.jobs ?? {})).toEqual(["plan", ...PLANNED, "gate"])
    expect(jobOf("gate").name).toBe("CI Gate")
  })

  test("each runs when Plan says so, side by side, in the shares that Plan gives it", () => {
    for (const job of PLANNED) {
      const planned = `needs.plan.outputs.plan).jobs.${job}`
      const { needs, if: when, strategy } = jobOf(job)
      expect({ job, needs, when, strategy }).toEqual({
        job,
        needs: "plan",
        when: `fromJSON(${planned}.run`,
        strategy: { "fail-fast": false, matrix: { share: `\${{ fromJSON(${planned}.shares }}` } },
      })
    }
  })

  test("get the plan from the job Plan, which plan.ts prints from the facts of the run", () => {
    expect(jobOf("plan").outputs).toEqual({ plan: "${{ steps.plan.outputs.plan }}" })
    const step = steps("plan").find(({ id }) => id === "plan")
    expect(step?.env).toEqual({
      EVENT: "${{ github.event_name }}",
      PRIVATE: "${{ github.event.repository.private }}",
    })
    // The changed paths of a pull request come from the commit that merges it and the one before.
    expect(steps("plan")[0]?.with).toMatchObject({ "fetch-depth": 2 })
  })

  /** Runs the step of Plan in a repository whose last commit holds `changes`, with a Bun that only lists. */
  const decide = (merge: boolean) => {
    const git = "git -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false"
    const commit = `${git} add -A && ${git} commit -qm next`
    const made = [
      "git init -q -b main . && mkdir web && seq 1 20 > web/a.ts",
      commit,
      "git checkout -qb work && git mv web/a.ts 'web/ä moved.ts' && mkdir docs && echo x > docs/b.md",
      commit,
      merge ? `git checkout -q main && ${git} merge -q --no-ff work -m merged` : "true",
    ].join(" && ")
    const step = steps("plan").find(({ id }) => id === "plan")?.run ?? ""
    const bun = `bun() { echo "$@" > "$RUNNER_TEMP/asked"; while [ $# -gt 0 ]; do if [ "$1" = --changed ]; then cp "$2" "$RUNNER_TEMP/paths"; fi; shift; done; echo '{"a":1}'; }\n`
    const ran = trial(
      `mkdir repo && cd repo && ${made} && mkdir -p tools/pictures && cp ../linux-env.sh tools/pictures/\n${step}`,
      { "linux-env.sh": bun, output: "" },
      { EVENT: "pull_request", PRIVATE: "true", GITHUB_OUTPUT: "../output" },
    )
    places.push(ran.where)
    const read = (name: string) =>
      existsSync(join(ran.where, name)) ? readFileSync(join(ran.where, name), "utf8") : ""
    return {
      code: ran.code,
      output: read("output"),
      asked: read("asked").trim(),
      paths: read("paths").split("\n").filter(Boolean).sort(),
    }
  }

  withBash("Plan hands on both paths of a moved file of a pull request", () => {
    const { code, output, asked, paths } = decide(true)
    expect({ code, output }).toEqual({ code: 0, output: 'plan={"a":1}\n' })
    expect(asked).toStartWith("tools/ci/plan.ts --event pull_request --private true --changed ")
    expect(paths).toEqual(["docs/b.md", "web/a.ts", "web/ä moved.ts"])
  })

  withBash("Plan names no paths, and so selects everything, when there is no merge to read them from", () => {
    const { code, asked } = decide(false)
    expect({ code, asked }).toEqual({
      code: 0,
      asked: "tools/ci/plan.ts --event pull_request --private true",
    })
  })

  test("of a push to main, build the Rust workspace with its tests, and run no test", () => {
    const pushed = plan({ event: "push", private: true }, jobsOfPlan, checks)
    const running = PLANNED.filter((job) => pushed.jobs[job]?.run)
    expect(running).toEqual(["static", "rust"])
    expect(pushed.jobs["rust"]?.checks).toEqual([])
    const build = steps("rust").filter(({ if: when }) => when === "github.event_name == 'push'")
    expect(toldBy(build)).toContain("cargo test --workspace --all-targets --no-run")
    // No other step of ci.yml starts a test of its own.
    const others = PLANNED.flatMap(steps).filter((step) => !build.includes(step))
    expect(toldBy(others)).not.toMatch(/cargo test|flutter test|bun test|playwright test/)
  })

  test("that run a check take every tool as needed", () => {
    for (const job of CHECKING) {
      const env = { ...ci.env, ...jobOf(job).env }
      expect({ job, every: env["PICKMAN_EVERY_TOOL"] }).toEqual({ job, every: 1 })
    }
  })

  test("that run a check take the Node of the image away first, and hide GITHUB_ACTIONS from it", () => {
    for (const job of CHECKING) {
      const run = place(job, RUNS)
      const node = place(job, /rm -f "\$node"/)
      expect({ job, node: node > -1 && node < run }).toEqual({ job, node: true })
      const lines = toldBy([steps(job)[run] ?? {}])
        .split("\n")
        .map((line) => line.trim())
      const at = (start: string) => lines.findIndex((line) => line.startsWith(start))
      expect({ job, install: at("bun install --frozen-lockfile") > -1 }).toEqual({ job, install: true })
      expect(at("bun tools/ci/run.ts ")).toBeGreaterThan(at("bun install --frozen-lockfile"))
      const unset = at("unset GITHUB_ACTIONS")
      expect({ job, unset: unset > -1 && unset < at("bun tools/ci/run.ts ") }).toEqual({ job, unset: true })
    }
  })

  test("run the checks of their own share of the plan", () => {
    for (const job of PLANNED) {
      const { env, run } = steps(job)[place(job, RUNS)] ?? {}
      expect({ job, env }).toEqual({
        job,
        env: { PLAN: "${{ needs.plan.outputs.plan }}", SHARE: "${{ matrix.share }}" },
      })
      expect(run).toContain(
        'bun tools/ci/run.ts --plan "$PLAN" --job "$GITHUB_JOB" --share "$SHARE" --repeat "$RUNNER_TEMP/repeat.txt"',
      )
    }
  })

  test("install the tools that their checks need, and the libraries of the browsers with them", () => {
    const calls = Object.fromEntries(
      Object.keys(ci.jobs ?? {}).flatMap((job) => {
        const call = toldBy(steps(job)).match(/setup-linux\.sh(.*)/)
        return call ? [[job, call[1]?.trim()]] : []
      }),
    )
    expect(calls).toEqual({
      plan: "bun",
      static: "bun flutter",
      tools: "--with-libraries",
      browser: "--with-libraries bun browsers",
      flutter: "bun flutter",
      rust: "bun",
      pictures: "--with-libraries",
      rest: "--with-libraries",
      gate: "bun",
    })
    const having = (inIt: RegExp) => Object.keys(ci.jobs ?? {}).filter((job) => place(job, inIt) > -1)
    expect(having(/jq -r \.rust versions\.json/)).toEqual([
      "static",
      "tools",
      "rust",
      "pictures-egui",
      "rest",
    ])
    expect(having(/bun tools\/quality\/install\.ts/)).toEqual(["static", "tools", "rest"])
  })
})

describe("the Rust of the jobs on Linux", () => {
  const INSTALLING = ["static", "tools", "rust", "rest"]
  const installs = (job: string) => steps(job)[place(job, /rustup toolchain install/)]?.run ?? "exit 9"
  const withCargo = process.platform === "win32" || onPath("cargo") ? withJq : testNeeding("cargo")
  const said = (...command: string[]) => Bun.spawnSync(command).stdout.toString().trim()

  /**
   * Runs the step of a job that installs Rust and then this script, as two steps in a home where the proxies
   * of rustup stand, which know no toolchain. Its rustup names the toolchain in this folder.
   */
  const inHome = (job: string, toolchain: string, script: string, files: Record<string, string> = {}) => {
    const proxies = ["cargo", "cargo-clippy", "cargo-fmt", "clippy-driver", "rustc", "rustfmt"].map(
      (name) => [
        `home/.cargo/bin/${name}`,
        `#!/bin/sh\necho "rustup could not choose a version of ${name} to run"\nexit 1\n`,
      ],
    )
    const ran = trial(
      `unset PICKMAN CARGO_HOME RUST_FOLDER RUSTUP_HOME RUSTUP_TOOLCHAIN
export HOME="$RUNNER_TEMP/home" GITHUB_ENV="$RUNNER_TEMP/env" PATH="$RUNNER_TEMP/bin:$PATH"
(${installs(job)}
)
set -a; . "$GITHUB_ENV"; set +a
${script}`,
      {
        ...Object.fromEntries(proxies),
        "bin/rustup": `#!/bin/sh\nif [ "$1" = which ]; then echo "${toolchain}/cargo"; fi\n`,
        "versions.json": readFileSync(join(ROOT, "versions.json"), "utf8"),
        ...files,
      },
    )
    places.push(ran.where)
    return ran
  }

  for (const job of INSTALLING)
    withCargo(`gives ${job} the Clippy and the rustfmt of its own toolchain, in every folder`, () => {
      const toolchain = join(said("rustc", "--print", "sysroot"), "bin")
      // A Bun that asks Cargo for two subcommands where the checks would.
      const bun = `#!/bin/sh
if [ "$1" != tools/ci/run.ts ]; then exit 0; fi
for folder in . rust /; do
  (cd "$folder" && cargo clippy --version && cargo fmt --version) 2>&1
done
`
      const check = steps(job)[place(job, RUNS)]?.run ?? "exit 9"
      const { code, out } = inHome(job, toolchain, `uname() { echo Linux; }\n${check}`, {
        [`home/.local/share/pickman/bun-${readVersions(ROOT).bun}/bun`]: bun,
        "tools/pictures/linux-env.sh": readFileSync(join(ROOT, "tools/pictures/linux-env.sh"), "utf8"),
        "rust/rust-toolchain.toml": readFileSync(join(ROOT, "rust/rust-toolchain.toml"), "utf8"),
      })
      const own = ["clippy-driver", "rustfmt"].map((tool) => said(join(toolchain, tool), "--version"))
      expect(own[0]).toStartWith("clippy ")
      expect({ code, said: out.trim().split("\n") }).toEqual({ code: 0, said: [...own, ...own, ...own] })
    })

  withJq("has its downloads where the cache of the job rust takes them from", () => {
    const { code, out, where } = inHome("rust", "/toolchain", 'echo "$CARGO_HOME"')
    const cached = steps("rust").find(({ uses = "" }) => uses.startsWith("actions/cache/restore@"))?.with
    const paths = String(cached?.["path"]).trim().split("\n")
    expect(code).toBe(0)
    expect(paths.map((path) => path.replace(/^~/, join(where, "home")))).toEqual([
      `${out.trim()}/registry`,
      `${out.trim()}/git/db`,
      "rust/target",
    ])
  })
})

describe("what a job of ci.yml leaves behind when it fails", () => {
  test("ends its log with the command that repeats what failed", () => {
    for (const job of CHECKING) {
      const last = steps(job).at(-1)
      expect({ job, when: last?.if }).toEqual({ job, when: "failure()" })
      expect(last?.run).toContain('"$RUNNER_TEMP/repeat.txt"')
    }
  })

  withBash("the last step prints the commands that the run left, or says that it left none", () => {
    for (const job of CHECKING) {
      const script = steps(job).at(-1)?.run ?? ""
      const failed = trial(script, { "repeat.txt": "bun run check --only 24-web-browser --shard 2/2\n" })
      const none = trial(script, {})
      places.push(failed.where, none.where)
      expect({ job, end: failed.out.trimEnd().split("\n").at(-1) }).toEqual({
        job,
        end: "bun run check --only 24-web-browser --shard 2/2",
      })
      expect({ job, code: none.code }).toEqual({ job, code: 0 })
      expect(none.out).toContain("No check failed")
    }
  })

  test("offers the new picture, the accepted one and the difference for a download", () => {
    const drawing = PLANNED.filter(
      (job) => job === REST || /pictures/.test(jobsOfPlan[job]?.checks?.join() ?? ""),
    )
    expect(drawing).toEqual(["pictures", "pictures-egui", "rest"])
    for (const job of drawing) {
      const offers = steps(job).findIndex(({ with: given }) => given?.["path"] === "build/pictures/")
      expect(offers).toBeGreaterThan(place(job, RUNS))
      expect(steps(job)[offers]).toMatchObject({
        if: "failure()",
        uses: expect.stringMatching(/^actions\/upload-artifact@/),
        with: { name: "pictures-from-${{ github.job }}-${{ strategy.job-index }}", overwrite: true },
      })
    }
  })
})

describe("the records of the shares", () => {
  /** The jobs that may run a check which writes records. */
  const writing = PLANNED.filter((job) => {
    const taken = plan({ event: "workflow_dispatch", private: true }, jobsOfPlan, checks).jobs[job]?.checks
    return job === REST || checks.some((check) => check.records === "writes" && taken?.includes(check.name))
  })
  const staging = (job: string) => steps(job).find(({ env }) => env?.["INDEX"] !== undefined)

  test("are offered by every share that writes some, also when a check of it failed", () => {
    expect(writing).toEqual(["browser", "flutter", "rust", "rest"])
    for (const job of writing) {
      const staged = steps(job).indexOf(staging(job) as Step)
      expect(staged).toBeGreaterThan(place(job, RUNS))
      expect(staging(job)).toMatchObject({
        if: "${{ !cancelled() }}",
        env: { INDEX: "${{ strategy.job-index }}" },
      })
      expect(steps(job)[staged + 1]).toMatchObject({
        if: "${{ !cancelled() }}",
        uses: expect.stringMatching(/^actions\/upload-artifact@/),
        with: {
          name: "records-${{ github.job }}-${{ strategy.job-index }}",
          path: "build/share/",
          "if-no-files-found": "ignore",
          overwrite: true,
        },
      })
    }
  })

  test("come together in the gate, which joins them", () => {
    const gate = steps("gate")
    const load = gate.findIndex(({ uses = "" }) => uses.startsWith("actions/download-artifact@"))
    // One folder for all: with a single artifact the action would make no folder of its own for it.
    expect(gate[load]?.with).toEqual({ pattern: "records-*", path: "build/records", "merge-multiple": true })
    const joins = place("gate", /--join build\/records/)
    expect(joins).toBeGreaterThan(load)
    expect(gate[joins]).toMatchObject({
      if: "${{ !cancelled() }}",
      env: { PLAN: "${{ needs.plan.outputs.plan }}" },
    })
  })

  withBash("are found by the join, whether one share wrote them or several", () => {
    for (const shares of [1, 2]) {
      const together = mkdtempSync(join(tmpdir(), "pickman-records-"))
      places.push(together)
      for (let index = 0; index < shares; index++) {
        const written = JSON.stringify({ cases: [{ name: `case ${index}`, result: "passed" }] })
        const ran = trial(
          staging("browser")?.run ?? "",
          { [`build/cases/web/part-${index}.json`]: written },
          { GITHUB_JOB: "browser", INDEX: `${index}` },
        )
        places.push(ran.where)
        expect({ code: ran.code, text: ran.text }).toEqual({ code: 0, text: "" })
        // What the download makes of it: the content of every artifact, in one folder.
        cpSync(join(ran.where, "build", "share"), join(together, "records"), { recursive: true })
      }
      joinRecords(together, join(together, "records"))
      const found = readdirSync(join(together, "build", "cases", "web")).sort()
      expect(found).toEqual(Array.from({ length: shares }, (_, index) => `part-${index}.json`))
    }
  })
})

describe("the gate of ci.yml", () => {
  test("runs also when a job before it failed or was cancelled, and needs every other job", () => {
    expect(jobOf("gate").if).toBe("${{ always() }}")
    expect(jobOf("gate").needs).toEqual(["plan", ...PLANNED])
  })

  test("asks gate.ts about the plan and the results of the jobs", () => {
    const step = steps("gate")[place("gate", /bun tools\/ci\/gate\.ts /)]
    expect(step?.env).toEqual({ PLAN: "${{ needs.plan.outputs.plan }}", RESULTS: "${{ toJSON(needs) }}" })
    expect(step?.run).toContain('bun tools/ci/gate.ts --plan "$PLAN" --results "$RESULTS"')
  })
})

describe("the caches of ci.yml", () => {
  const all = () =>
    Object.entries(ci.jobs ?? {}).flatMap(([job]) => steps(job).map((step) => ({ job, step })))
  const using = (action: string) => all().filter(({ step }) => step.uses?.startsWith(`actions/${action}@`))

  test("are saved by a run for main alone", () => {
    // The action that restores and saves at once would save for every branch.
    expect(using("cache")).toEqual([])
    const saves = using("cache/save")
    expect(saves.length).toBeGreaterThan(0)
    for (const { job, step } of saves)
      expect({ job, when: step.if }).toEqual({
        job,
        when: expect.stringMatching(
          /^github\.ref == 'refs\/heads\/main' && steps\.[\w-]+\.outputs\.cache-hit != 'true'$/,
        ),
      })
    for (const [, workflow] of workflows.filter(([file]) => file !== "ci.yml"))
      expect(JSON.stringify(workflow)).not.toContain("actions/cache")
  })

  test("are saved by jobs that a push to main runs, and read by their keys", () => {
    const pushed = plan({ event: "push", private: true }, jobsOfPlan, checks)
    const saves = using("cache/save")
    expect(saves.map(({ job }) => job)).toEqual(["static", "rust"])
    for (const { job } of saves) expect(pushed.jobs[job]?.run).toBe(true)
    const what = (steps: typeof saves) => new Set(steps.map(({ step }) => JSON.stringify(step.with)))
    expect(what(using("cache/restore"))).toEqual(what(saves))
  })
})

describe("what the other workflows of GitHub run", () => {
  test("is the check that a person runs, after a frozen install", () => {
    const lines = shellOf("pictures-egui.yml")
      .split("\n")
      .map((line) => line.trim())
    expect(lines.indexOf("bun install --frozen-lockfile")).toBeGreaterThan(-1)
    expect(lines.indexOf("bun run check rust")).toBeGreaterThan(
      lines.indexOf("bun install --frozen-lockfile"),
    )
    // With this variable Bun writes the names of the test files in another way than the check reads them.
    const unset = lines.indexOf("unset GITHUB_ACTIONS")
    expect(unset > -1 && unset < lines.indexOf("bun run check rust")).toBe(true)
  })

  test("is every case of Flutter on an iPhone", () => {
    expect(shellOf("ios.yml")).toContain("flutter test integration_test -d ")
  })

  test("offers the new picture, the accepted one and the difference when a run fails", () => {
    const steps = stepsOf("pictures-egui.yml")
    const check = steps.findIndex(({ run = "" }) => /^bun run check/m.test(run))
    const offers = steps.findIndex(({ uses = "" }) => uses.startsWith("actions/upload-artifact@"))
    expect(check).toBeGreaterThan(-1)
    expect(offers).toBeGreaterThan(check)
    expect(steps[offers]).toMatchObject({ if: "failure()", with: { path: "build/pictures/" } })
  })
})

describe("the disk of the jobs on Linux that install the most", () => {
  test("is read before the checks, and after them also when they failed", () => {
    for (const job of HEAVY) {
      expect(steps(job)[place(job, RUNS) - 1]).toMatchObject({ run: "df -h" })
      const after = steps(job).findIndex(({ if: when, run }) => when === "always()" && run === "df -h")
      expect(after).toBeGreaterThan(place(job, RUNS))
    }
  })

  test("loses the large tools of the image that no check uses, before anything is installed", () => {
    for (const job of HEAVY) {
      const taken = place(job, /^sudo rm -rf /m)
      expect(taken).toBeGreaterThan(-1)
      expect(taken).toBeLessThan(place(job, /setup-linux.sh/))
      for (const folder of ["lib/android", "share/dotnet", ".ghcup", "share/swift", "CodeQL"])
        expect(steps(job)[taken]?.run).toContain(folder)
    }
  })

  test("holds a build of Rust without what only a debugger and the next build read", () => {
    expect(ci.env).toMatchObject({ CARGO_PROFILE_DEV_DEBUG: 0, CARGO_INCREMENTAL: 0 })
  })
})

describe("the Node that the image of a runner brings along", () => {
  /** The steps that take it away on Linux. */
  const taking = () =>
    CHECKING.filter((job) => job !== "pictures-egui").map(
      (job) => steps(job)[place(job, /rm -f "\$node"/)]?.run ?? "",
    )

  test("is taken away in the same way by every job on Linux", () => {
    expect(new Set(taking()).size).toBe(1)
    expect(taking()[0]).toContain('sudo rm -f "$node"')
  })

  /** Runs that step where linux-env.sh sets a PATH of two folders, each with a `node`, and of no other. */
  const take = (sudo: string) => {
    const node = "#!/bin/sh\n"
    const ran = trial(taking()[0] ?? "", {
      "first/node": node,
      "second/node": node,
      "first/sudo": `#!/bin/sh\n${sudo}\n`,
      "tools/pictures/linux-env.sh": `export PATH="$RUNNER_TEMP/first:$RUNNER_TEMP/second"\n`,
    })
    places.push(ran.where)
    const left = ["first", "second"].filter((folder) => existsSync(join(ran.where, folder, "node")))
    return { code: ran.code, left, text: ran.text }
  }

  withBash("is found in every folder of the PATH that the check gets", () => {
    expect(take('PATH=/usr/bin:/bin exec "$@"')).toEqual({ code: 0, left: [], text: "" })
  })

  withBash("ends the run with a word that says so when one is left", () => {
    const { code, text } = take("exit 1")
    expect(code).toBe(1)
    expect(text).toContain("Node is still on the PATH")
  })
})

describe("the jobs of security.yml", () => {
  const scanning = (job: string): Step[] => security.jobs?.[job]?.steps ?? []
  const needs = "needs.plan.outputs.plan"

  test("are Plan, the scans and the gate that is called Security Gate, each with 20 minutes", () => {
    const all = Object.entries(security.jobs ?? {})
    expect(all.map(([name, job]) => [name, job["timeout-minutes"]])).toEqual([
      ["plan", 20],
      ["dependencies", 20],
      ["secrets", 20],
      ["workflows", 20],
      ["semgrep", 20],
      ["codeql", 20],
      ["gate", 20],
    ])
    expect(security.jobs?.["gate"]?.name).toBe("Security Gate")
  })

  test("of the dependencies and of CodeQL run when Plan says so", () => {
    const decided = Object.keys(planSecurity({ event: "schedule", private: true }).jobs)
    expect(decided).toEqual(["dependencies", "codeql"])
    for (const job of decided)
      expect(security.jobs?.[job]).toMatchObject({
        needs: "plan",
        if: `fromJSON(${needs}).jobs.${job}.run`,
      })
  })

  test("of the secrets, the workflows and Semgrep run every time, and wait for no other job", () => {
    for (const job of ["secrets", "workflows", "semgrep"]) {
      const { if: when, needs: before, steps = [] } = security.jobs?.[job] ?? {}
      expect({ job, when, before, steps: steps.length > 0 }).toEqual({
        job,
        when: undefined,
        before: undefined,
        steps: true,
      })
    }
  })

  test("end in a gate that runs always, needs every other job and asks gate.ts", () => {
    const { gate, ...others } = security.jobs ?? {}
    expect(gate).toMatchObject({ if: "${{ always() }}", needs: Object.keys(others) })
    const step = scanning("gate").find(({ run = "" }) => run.includes("tools/ci/gate.ts"))
    expect(step?.env).toEqual({ PLAN: `\${{ ${needs} }}`, RESULTS: "${{ toJSON(needs) }}" })
    expect(step?.run).toContain('bun tools/ci/gate.ts --plan "$PLAN" --results "$RESULTS"')
  })

  describe("Plan", () => {
    const step = () => scanning("plan").find(({ id }) => id === "plan")
    const SHA = "0".repeat(40)

    /** Runs its step for a pull request that is merged, or a push of two commits, with a Bun that only lists. */
    const decide = (event: string, before: string) => {
      const git = "git -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false"
      const commit = (file: string) => `echo x > ${file} && ${git} add -A && ${git} commit -qm ${file}`
      const made = [
        `git init -q -b main . && ${commit("old")} && FIRST="$(git rev-parse HEAD)"`,
        ...["git checkout -qb work", commit("one"), commit("two")],
        event === "pull_request"
          ? `git checkout -q main && ${git} merge -q --no-ff work -m merged`
          : "git checkout -q work",
      ].join(" && ")
      const bun = `bun() { echo "$@" > "$RUNNER_TEMP/asked"; while [ $# -gt 0 ]; do if [ "$1" = --changed ]; then cp "$2" "$RUNNER_TEMP/paths"; fi; shift; done; echo '{"a":1}'; }\n`
      const ran = trial(
        `mkdir repo && cd repo && ${made} && mkdir -p tools/pictures && cp ../linux-env.sh tools/pictures/\nBEFORE="${before}"\n${step()?.run ?? ""}`,
        { "linux-env.sh": bun, output: "", asked: "", paths: "" },
        { EVENT: event, PRIVATE: "true", GITHUB_OUTPUT: "../output" },
      )
      places.push(ran.where)
      const read = (name: string) => readFileSync(join(ran.where, name), "utf8")
      return {
        code: ran.code,
        output: read("output"),
        narrowed: read("asked").includes("--changed"),
        asked: read("asked")
          .trim()
          .replace(/ --changed .*/, ""),
        paths: read("paths").split("\n").filter(Boolean).sort(),
      }
    }

    test("gets the facts of the run and the whole history, and hands on what plan.ts prints", () => {
      expect(security.jobs?.["plan"]?.outputs).toEqual({ plan: "${{ steps.plan.outputs.plan }}" })
      expect(step()?.env).toEqual({
        EVENT: "${{ github.event_name }}",
        PRIVATE: "${{ github.event.repository.private }}",
        BEFORE: "${{ github.event.before }}",
      })
      // A push may bring more commits than one, and the one before them is asked for its files.
      expect(scanning("plan")[0]?.with).toMatchObject({ "fetch-depth": 0 })
    })

    withBash.each([
      ["a pull request, also when it was pushed to again", "pull_request", "$(git rev-parse work^)"],
      ["a push of several commits", "push", "$FIRST"],
    ])("names every path of %s", (_, event, before) => {
      expect(decide(event, before)).toEqual({
        code: 0,
        output: 'plan={"a":1}\n',
        narrowed: true,
        asked: `tools/ci/plan.ts --workflow security --event ${event} --private true`,
        paths: ["one", "two"],
      })
    })

    withBash.each([
      ["a push whose start is not there", "push", SHA],
      ["the run of Saturday", "schedule", ""],
      ["a run by hand", "workflow_dispatch", ""],
    ])("names no paths, and so selects everything, for %s", (_, event, before) => {
      expect(decide(event, before)).toMatchObject({ code: 0, output: 'plan={"a":1}\n', narrowed: false })
    })
  })

  const SCANNER = readFileSync(join(ROOT, "tools", "security", "scanner.sh"), "utf8")
  /** The step of a job that starts a scanner with these words. */
  const stepOf = (job: string, words: string) =>
    scanning(job).find(({ run = "" }) => new RegExp(`^scan ${words} `, "m").test(run))

  /** Runs a step whose scanner is this script, in a folder with these files. */
  const tryStep = (step: Step | undefined, tool: string, script: string, files: Record<string, string>) => {
    const ran = trial(`PATH="$RUNNER_TEMP/bin:$PATH"\n${step?.run ?? "exit 9"}`, {
      [`bin/${tool}`]: `#!/bin/sh\nif [ "$1" = --version ]; then echo "${tool} of a test"; exit 0; fi\n${script}\n`,
      "tools/security/scanner.sh": SCANNER,
      ...files,
    })
    places.push(ran.where)
    return ran
  }

  /** Runs a step whose scanner says this and ends with this code. */
  const sayIn = (
    step: Step | undefined,
    tool: string,
    says: string,
    code = 0,
    files: Record<string, string> = {},
  ) => tryStep(step, tool, `cat "$RUNNER_TEMP/says"\nexit ${code}`, { says: `${says}\n`, ...files })

  describe("the scanners of the dependencies", () => {
    const step = (tool: string) => stepOf("dependencies", tool)
    const LOCKS = ["bun.lock", "flutter/gallery/pubspec.lock", "rust/Cargo.lock"]
    const read = (lock: string, count: number) =>
      `Scanned /home/runner/work/pickman/${lock} file and found ${count} packages`
    const gathered = (count: number) =>
      `[INFO] gathering crates for rust/Cargo.toml\n[INFO] gathered ${count} crates in 2ms`

    const scan = (tool: string, says: string, code = 0) => sayIn(step(tool), tool, says, code)

    test("are installed from versions.json, and both run although the other one failed", () => {
      const install = scanning("dependencies").findIndex(({ id }) => id === "scanners")
      expect(toldBy([scanning("dependencies")[install] ?? {}])).toContain(
        "install_scanner osv-scanner\ninstall_scanner cargo-deny",
      )
      expect(scanning("dependencies").indexOf(step("osv-scanner") as Step)).toBeGreaterThan(install)
      expect(step("cargo-deny")?.if).toBe("${{ !cancelled() && steps.scanners.outcome == 'success' }}")
    })

    test("read the three lock files with the one list of accepted advisories", () => {
      const told = toldBy([step("osv-scanner") ?? {}])
      for (const lock of LOCKS) expect(told).toContain(lock)
      expect(told).toContain("--config osv-scanner.toml")
      // cargo-deny fails for no advisory, and for a crate of which it cannot tell whether it is yanked.
      const denied = toldBy([step("cargo-deny") ?? {}])
      for (const option of ["--config rust/deny.toml", "--allow vulnerability", "--deny index-failure"])
        expect(denied).toContain(option)
    })

    withBash.each([
      ["osv-scanner", LOCKS.map((lock) => read(lock, 1)).join("\n")],
      ["cargo-deny", gathered(1)],
    ])("%s passes when it names what it was given", (tool, says) => {
      const { code, text } = scan(tool, says)
      expect({ code, text }).toEqual({ code: 0, text: `${says}\n` })
    })

    withBash.each([
      ...LOCKS.flatMap((lock) => {
        const others = LOCKS.filter((other) => other !== lock).map((other) => read(other, 9))
        return [
          ["osv-scanner", `does not name ${lock}`, others.join("\n"), lock],
          ["osv-scanner", `finds no package in ${lock}`, [...others, read(lock, 0)].join("\n"), lock],
        ]
      }),
      ["osv-scanner", "says nothing", "", "bun.lock"],
      ["cargo-deny", "says nothing", "", "rust/Cargo.toml"],
      ["cargo-deny", "gathers no crate", gathered(0), "rust/Cargo.toml"],
      [
        "cargo-deny",
        "reads another workspace",
        "[INFO] gathering crates for a/Cargo.toml\n[INFO] gathered 9 crates in 2ms",
        "rust/Cargo.toml",
      ],
    ] as [string, string, string, string][])("%s fails its job when it %s", (tool, _, says, missing) => {
      const { code, text } = scan(tool, says)
      expect(code).toBe(1)
      expect(text).toContain(`${tool} did not read ${missing}`)
    })

    withBash.each(["osv-scanner", "cargo-deny"])(
      "%s that fails ends with its command line and its version",
      (tool) => {
        const { code, text } = scan(tool, "what it found", 4)
        expect(code).toBe(1)
        expect(text).toStartWith("what it found\n")
        expect(text).toContain(`${tool} ended with 4`)
        expect(text).toMatch(new RegExp(`^  ${tool} .*--config \\S+`, "m"))
        expect(text).toEndWith(`${tool} of a test\n`)
      },
    )
  })

  describe("the scanner of the secrets", () => {
    const files = () => stepOf("secrets", "gitleaks dir")
    const commits = () => stepOf("secrets", "gitleaks git")

    test("is installed from versions.json, and reads the commits although it found something in a file", () => {
      const install = scanning("secrets").findIndex(({ id }) => id === "scanner")
      expect(toldBy([scanning("secrets")[install] ?? {}])).toContain("install_scanner gitleaks")
      expect(scanning("secrets").indexOf(files() as Step)).toBeGreaterThan(install)
      expect(commits()?.if).toBe("${{ !cancelled() && steps.scanner.outcome == 'success' }}")
    })

    test("gets every commit, and not only the last one", () => {
      const checkout = scanning("secrets").find(({ uses = "" }) => uses.startsWith("actions/checkout@"))
      expect(checkout?.with).toEqual({ "persist-credentials": false, "fetch-depth": 0 })
    })

    test("tells where a secret stands and hides its value, with the one list of accepted findings", () => {
      for (const step of [files(), commits()])
        for (const option of ["--redact", "--no-color", "--verbose", "--config .gitleaks.toml"])
          expect(toldBy([step ?? {}])).toMatch(new RegExp(`^scan gitleaks .*${option}( |$)`, "m"))
    })

    const git = "git -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false"
    const commit = (name: string) => `echo x > ${name} && ${git} add ${name} && ${git} commit -qm ${name}`
    const merge = `git checkout -q main && ${git} merge -q --no-ff work -m merged`

    /** Runs the step of the commits where a branch `work` was made so, with a Gitleaks that is this script. */
    const inClone = (event: string, work: string[], script: string) => {
      const made = [`git init -q -b main . && ${commit("old")} && git checkout -qb work`, ...work]
      const run = `${made.join(" && ")}\nEVENT=${event}\n${commits()?.run ?? "exit 9"}`
      return tryStep({ run }, "gitleaks", script, {})
    }

    /** The commits that the step gives to Gitleaks when `work` has two, and another branch has one. */
    const given = (event: string, merged: boolean) => {
      const elsewhere = `git checkout -qb other && ${commit("elsewhere")} && git checkout -q -`
      const lists = `for option in "$@"; do
  case "$option" in --log-opts=*) git log --format='read %s' $(echo "$option" | cut -d= -f2-) ;; esac
done
echo '4 commits scanned.'`
      const work = [commit("one"), commit("two"), merged ? merge : "true", elsewhere]
      const { code, out } = inClone(event, work, lists)
      return { code, read: [...out.matchAll(/^read (.+)$/gm)].map(([, name]) => name).sort() }
    }

    withBash("reads the commits that a pull request adds", () => {
      expect(commits()?.env).toEqual({ EVENT: "${{ github.event_name }}" })
      expect(given("pull_request", true)).toEqual({ code: 0, read: ["merged", "one", "two"] })
    })

    withBash.each([
      ["a push", "push", true],
      ["the run of Saturday", "schedule", true],
      ["a pull request that is not checked out as its merge", "pull_request", false],
    ] as [string, string, boolean][])("reads the whole history for %s", (_, event, merged) => {
      const whole = ["old", "one", "two", ...(merged ? ["merged"] : [])].sort()
      expect(given(event, merged)).toEqual({ code: 0, read: whole })
    })

    withBash("passes when it names what it was given", () => {
      expect(sayIn(files(), "gitleaks", "INF scanned ~10642209 bytes (10.64 MB) in 164ms").code).toBe(0)
      expect(inClone("pull_request", [commit("one"), merge], "echo 'INF 1 commits scanned.'").code).toBe(0)
    })

    // Gitleaks counts only the commits that add a line.
    withBash("passes for a pull request that only takes lines away", () => {
      const work = [`git rm -q old && ${git} commit -qm gone`, merge]
      const { code, text } = inClone("pull_request", work, "echo 'INF 0 commits scanned.'")
      expect(code).toBe(0)
      expect(text).toContain("adds a line")
    })

    withBash.each([
      ["no byte of a file", "INF scanned ~0 bytes (0) in 1ms"],
      ["nothing", ""],
    ])("fails its job when it reads %s", (_, says) => {
      const { code, text } = sayIn(files(), "gitleaks", says)
      expect(code).toBe(1)
      expect(text).toContain("gitleaks did not read the files")
    })

    withBash.each([
      ["none of the commits", [commit("one"), merge], "INF 0 commits scanned."],
      ["nothing of the commits", [commit("one"), merge], ""],
      [
        "a clone without a commit",
        ["git update-ref -d HEAD", "git checkout -q --orphan none"],
        "0 commits scanned.",
      ],
    ])("fails its job when it reads %s", (_, work, says) => {
      const { code, text } = inClone("pull_request", work, `echo '${says}'`)
      expect(code).toBe(1)
      expect(text).toContain("gitleaks did not read a commit")
    })

    withBash("fails its job when it finds a secret", () => {
      const found = "echo 'WRN leaks found: 1'; exit 1"
      for (const { code, text } of [
        tryStep(files(), "gitleaks", found, {}),
        inClone("pull_request", [commit("one"), merge], found),
      ]) {
        expect(code).toBe(1)
        expect(text).toContain("gitleaks ended with 1")
      }
    })
  })

  describe("Semgrep", () => {
    const step = () => scanning("semgrep").find(({ run = "" }) => /\bsemgrep scan\b/.test(run))
    const { version, files } = readVersions(ROOT).tools["semgrep"]!
    const image = `${files["linux-x64"]!.name}@sha256:${files["linux-x64"]!.sha256}`
    const RULE = "javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp"

    /** What Semgrep says of a whole tree, and of a change with this many files. */
    const whole = (...languages: string[]) =>
      [
        "  Scanning 9 files tracked by git with 1081 Code rules:",
        ...languages.map((language) => `  ${language}              163     384`),
        "Ran 543 rules on 9 files: 16 findings.",
      ].join("\n")
    const changed = (count: number) =>
      [
        `  Scanning ${count} files tracked by git with 1081 Code rules:`,
        `Ran 210 rules on ${count} files: 0 findings.`,
      ].join("\n")

    /** What it writes with --json, for the one who reads it on the other side of a pipe. */
    const FOUND = { results: [] as unknown[], errors: [] as unknown[] }

    const git = "git -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false"
    const commit = (file: string) =>
      `mkdir -p "$(dirname ${file})" && echo x >> ${file} && ${git} add -A && ${git} commit -qm next`
    const merge = `git checkout -q main && ${git} merge -q --no-ff work -m merged`

    type Trial = { says?: string; found?: unknown; code?: number; made?: string[]; base?: string }
    /**
     * Runs the step in a repository with a commit `old` on main and what `made` adds on a branch `work`, with a
     * Docker that notes what it is asked and answers as a Semgrep of a test.
     */
    const run = (event: string, { says = "", found = FOUND, code = 0, made = [], base = "" }: Trial = {}) => {
      const docker = `#!/bin/sh
case "$*" in *" --version") echo "${version} of a test"; exit 0 ;; esac
printf '%s\\n' "$@" >> "$RUNNER_TEMP/asked"
cat "$RUNNER_TEMP/says" >&2
cat "$RUNNER_TEMP/found"
exit ${code}
`
      const setUp = [
        "cd repo",
        `git init -q -b main . && ${commit("old.ts")} && git checkout -qb work`,
        ...made,
      ].join(" && ")
      const ran = trial(
        `PATH="$RUNNER_TEMP/bin:$PATH"\n${setUp}\nEVENT=${event} BASE="${base}"\n${step()?.run ?? "exit 9"}`,
        {
          "bin/docker": docker,
          says: `${says}\n`,
          found: typeof found === "string" ? found : JSON.stringify(found),
          "repo/tools/security/scanner.sh": SCANNER,
          "repo/versions.json": readFileSync(join(ROOT, "versions.json"), "utf8"),
        },
      )
      places.push(ran.where)
      const read = (command: string) =>
        Bun.spawnSync(["bash", "-c", command], { cwd: join(ran.where, "repo") })
          .stdout.toString()
          .trim()
      const noted = join(ran.where, "asked")
      const asked = existsSync(noted) ? readFileSync(noted, "utf8").trim().split("\n") : []
      return { ...ran, asked, read }
    }
    /** What follows `semgrep scan`. */
    const given = (asked: string[]) => asked.slice(asked.indexOf("scan") + 1)
    const pull = { made: [commit("one.ts"), merge], says: changed(1) }

    test("gets the event, the base and every commit, which the comparison with the base needs", () => {
      expect(step()?.env).toEqual({
        EVENT: "${{ github.event_name }}",
        BASE: "${{ github.event.pull_request.base.sha }}",
      })
      const checkout = scanning("semgrep").find(({ uses = "" }) => uses.startsWith("actions/checkout@"))
      expect(checkout?.with).toEqual({ "persist-credentials": false, "fetch-depth": 0 })
    })

    withJq("runs from the image of versions.json, taken by its digest, as the user of the runner", () => {
      const { code, asked, where } = run("pull_request", pull)
      expect(code).toBe(0)
      const at = asked.indexOf(image)
      expect(asked.slice(at, at + 3)).toEqual([image, "semgrep", "scan"])
      expect(asked.slice(0, at)).toContain(`${realpathSync(join(where, "repo"))}:/src`)
      // Else git in the image refuses a checkout that belongs to another user.
      expect(asked.slice(0, at)).toContain("--user")
    })

    withJq("loads the three packs without metrics, and leaves out the one rule", () => {
      const options = given(run("schedule", { says: whole("ts", "rust") }).asked)
      const after = (option: string) =>
        options.flatMap((word, at) => (word === option ? [options[at + 1]] : []))
      expect(after("--config")).toEqual(["p/default", "p/typescript", "p/rust"])
      expect(after("--exclude-rule")).toEqual([RULE])
      expect(options).toContain("--metrics=off")
    })

    withJq("reads TypeScript and Rust in every run, and no other file", () => {
      for (const [event, trial] of [
        ["pull_request", pull],
        ["push", { says: whole("ts", "rust") }],
      ] as const) {
        const options = given(run(event, trial).asked)
        const included = options.flatMap((word, at) => (word === "--include" ? [options[at + 1]] : []))
        expect({ event, included }).toEqual({ event, included: ["*.ts", "*.rs"] })
      }
    })

    // The logs of a public repository are public, and some of the rules look for secrets.
    for (const [event, trial] of [
      ["pull_request", { ...pull, code: 1 }],
      ["push", { says: whole("ts", "rust") }],
    ] as const)
      withJq(`names the file, the line and the rule of each finding for ${event}, and shows no code`, () => {
        const value = crypto.randomUUID()
        const at = (path: string, line: number, check_id: string) => ({
          check_id,
          path,
          start: { line, col: 20 },
          // The line stands in `lines`, and a message may quote a part of it.
          extra: { lines: `const id = "${value}"`, message: `Detected ${value}`, severity: "ERROR" },
        })
        const syntax = {
          level: "warn",
          type: ["PartialParsing", []],
          message: `\`${value}\` was unexpected`,
          path: "tools/b.ts",
        }
        const found = {
          results: [at("tools/a.ts", 7, "a.secret"), at("rust/b.rs", 12, "an.unsafe")],
          errors: [syntax],
        }
        const { code, text } = run(event, { ...trial, found })
        expect(code).toBe(event === "push" ? 0 : 1)
        expect(text).toContain("\ntools/a.ts:7: a.secret\nrust/b.rs:12: an.unsafe\n")
        expect(text).not.toContain(value)
        expect(given(run(event, { ...trial, found }).asked)).toContain("--json")
      })

    withJq("says why it broke down, and of a file only which one it was", () => {
      const value = crypto.randomUUID()
      const errors = [
        { level: "error", type: "SemgrepError", message: "Failed to download configuration HTTP 404." },
        { level: "error", type: "Fatal error", message: `broke down at ${value}`, path: "tools/a.ts" },
      ]
      const { code, text } = run("push", { says: "", found: { results: [], errors }, code: 7 })
      expect(code).toBe(1)
      expect(text).toContain("SemgrepError: Failed to download configuration HTTP 404.\n")
      expect(text).toContain("Fatal error: tools/a.ts\n")
      expect(text).not.toContain(value)
      expect(text).toContain("semgrep ended with 7")
    })

    for (const [what, found] of [
      ["nothing", ""],
      ["something else than its findings", "a text"],
    ] as const)
      withJq(`fails when Semgrep passes and writes ${what}`, () => {
        const { code, text } = run("push", { says: whole("ts", "rust"), found })
        expect(code).toBe(1)
        expect(text).toMatch(/semgrep ended with [1-9]/)
      })

    test("has no rule of its own, and none of Semgrep, in the repository", () => {
      const tracked = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: ROOT }).stdout.toString().split("\0")
      expect(tracked.length).toBeGreaterThan(100)
      // A file of rules may have any name, and Semgrep knows it by its list of rules.
      const rules = tracked.filter(
        (path) =>
          existsSync(join(ROOT, path)) &&
          (/(^|\/)\.?semgrep[^/]*(\/|\.ya?ml$)/i.test(path) ||
            (/\.ya?ml$/i.test(path) && /^rules:/m.test(readFileSync(join(ROOT, path), "utf8")))),
      )
      expect(rules).toEqual([])
    })

    withJq("fails a pull request only for what its base, the commit before the merge, does not have", () => {
      // The base of the event may be behind the one that is merged into.
      const { code, asked, read } = run("pull_request", { ...pull, base: "0".repeat(40) })
      expect(code).toBe(0)
      expect(given(asked).slice(-3)).toEqual(["--baseline-commit", read("git rev-parse HEAD^1"), "--error"])
    })

    for (const event of ["push", "schedule", "workflow_dispatch"])
      withJq(`lists everything for ${event} and fails for none`, () => {
        const says = whole("ts", "rust")
        const { code, asked } = run(event, { says, made: [commit("one.ts"), merge] })
        expect(code).toBe(0)
        for (const option of ["--error", "--baseline-commit"]) expect(given(asked)).not.toContain(option)
      })

    /** A commit that no checkout of a branch holds, in a repository that is then the origin. */
    const elsewhere = [
      `git init -q --bare ../origin.git && git remote add origin ../origin.git`,
      `git checkout -qb base main && ${commit("of-base.ts")}`,
      `git push -q origin HEAD:base && git rev-parse HEAD > ../base`,
      `git clone -q --single-branch --branch main "file://$PWD" ../clone`,
      `cp -R tools versions.json ../clone && cd ../clone`,
      `git remote set-url origin ../origin.git`,
    ]

    withJq("fetches the base of a pull request that is not in the checkout", () => {
      const made = [...elsewhere, commit("one.ts")]
      const { code, asked, text } = run("pull_request", { made, base: "$(cat ../base)", says: changed(1) })
      expect({ code, text }).toMatchObject({ code: 0 })
      expect(given(asked).at(-3)).toBe("--baseline-commit")
      expect(given(asked).at(-2)).toMatch(/^[0-9a-f]{40}$/)
    })

    withJq("fails when the base cannot be fetched, and starts no scan", () => {
      const { code, asked, text } = run("pull_request", { made: [commit("one.ts")], base: "0".repeat(40) })
      expect(code).not.toBe(0)
      // The repository of this trial has no origin to fetch from.
      expect(text).toContain("'origin' does not appear to be a git repository")
      expect(asked).toEqual([])
    })

    for (const [what, event] of [
      ["a pull request", "pull_request"],
      ["a push", "push"],
    ] as const)
      withJq(`fails ${what} when the rules cannot be loaded, and says how to repeat it`, () => {
        const { code, text } = run(event, { ...pull, says: "Failed to resolve 'semgrep.dev'", code: 2 })
        expect(code).toBe(1)
        expect(text).toContain("semgrep ended with 2")
        expect(text).toMatch(/^ {2}semgrep scan .*--config p\/default /m)
        expect(text).toEndWith(`${version} of a test\n`)
      })

    withJq("fails for a finding of a pull request", () => {
      const { code, text } = run("pull_request", { ...pull, code: 1 })
      expect(code).toBe(1)
      expect(text).toContain("semgrep ended with 1")
    })

    for (const [what, says, missing] of [
      ["says nothing", "", "TypeScript"],
      ["reads no TypeScript", whole("rust"), "TypeScript"],
      ["reads no Rust", whole("ts"), "Rust"],
    ] as const)
      withJq(`fails a push when it ${what}`, () => {
        const { code, text } = run("push", { says, made: [commit("one.ts")] })
        expect(code).toBe(1)
        expect(text).toContain(`semgrep did not read ${missing}`)
      })

    for (const [what, says, missing] of [
      ["says nothing", "", "its rules"],
      ["reads no file of a change in TypeScript", changed(0), "the change"],
    ] as const)
      withJq(`fails a pull request when it ${what}`, () => {
        const { code, text } = run("pull_request", { ...pull, says })
        expect(code).toBe(1)
        expect(text).toContain(`semgrep did not read ${missing}`)
      })

    // Semgrep leaves the folders of tests out by itself.
    for (const [what, work] of [
      ["changes only a text", commit("notes.md")],
      ["changes only a test in a folder of its own", commit("rust/tests/it.rs")],
      ["only takes a file away", `git rm -q old.ts && ${git} commit -qm gone`],
    ] as const)
      withJq(`passes a pull request that ${what}, with nothing to read`, () => {
        expect(run("pull_request", { made: [work, merge], says: changed(0) }).code).toBe(0)
      })
  })

  describe("the job CodeQL", () => {
    const codeql = () => security.jobs?.["codeql"] ?? {}

    test("reads TypeScript, Rust and the workflows, and builds none of them", () => {
      expect(codeql().strategy).toEqual({
        "fail-fast": false,
        matrix: { language: ["javascript-typescript", "rust", "actions"] },
      })
      const [, init, analyze, ...more] = codeql().steps ?? []
      expect(more).toEqual([])
      expect(init?.uses).toStartWith("github/codeql-action/init@")
      expect(init?.with).toEqual({ languages: "${{ matrix.language }}", "build-mode": "none" })
      // Both halves are of one release of the action.
      expect(analyze?.uses).toBe(init?.uses?.replace("/init@", "/analyze@"))
      expect(analyze?.with).toEqual({ category: "/language:${{ matrix.language }}" })
    })

    test("fails when the analysis breaks down", () => {
      for (const part of [codeql(), ...(codeql().steps ?? [])])
        expect(Object.keys(part)).not.toContain("continue-on-error")
    })
  })

  describe("the scanners of the workflows", () => {
    const FILES = { ".github/workflows/a.yml": "", ".github/workflows/b.yaml": "" }
    const NAMES = Object.keys(FILES)
    const read = {
      zizmor: (file: string) => ` INFO audit: zizmor: completed ${file}`,
      actionlint: (file: string) => `verbose: Found total 0 errors in 5 ms for ${file}`,
    }
    const TOOLS = ["zizmor", "actionlint"] as const
    const step = (tool: string) => stepOf("workflows", tool)

    test("are installed from versions.json, and both run although the other one failed", () => {
      const install = scanning("workflows").findIndex(({ id }) => id === "scanners")
      expect(toldBy([scanning("workflows")[install] ?? {}])).toContain(
        "install_scanner zizmor\ninstall_scanner actionlint",
      )
      expect(scanning("workflows").indexOf(step("zizmor") as Step)).toBeGreaterThan(install)
      expect(step("actionlint")?.if).toBe("${{ !cancelled() && steps.scanners.outcome == 'success' }}")
    })

    withBash.each([...TOOLS])("%s passes when it names every workflow file", (tool) => {
      const says = NAMES.map(read[tool]).join("\n")
      const { code, text } = sayIn(step(tool), tool, says, 0, FILES)
      expect({ code, text }).toEqual({ code: 0, text: `${says}\n` })
    })

    withBash.each(TOOLS.flatMap((tool) => NAMES.map((file) => [tool, file] as const)))(
      "%s fails its job when it does not name %s",
      (tool, file) => {
        const others = NAMES.filter((name) => name !== file).map(read[tool])
        const { code, text } = sayIn(step(tool), tool, others.join("\n"), 0, FILES)
        expect(code).toBe(1)
        expect(text).toContain(`${tool} did not read ${file}`)
      },
    )

    withBash.each([...TOOLS])("%s fails its job when there is no workflow file", (tool) => {
      const { code, text } = sayIn(step(tool), tool, "no finding")
      expect(code).toBe(1)
      expect(text).toContain(`${tool} did not read .github/workflows/`)
    })

    withBash.each([...TOOLS])("%s fails its job when it finds something", (tool) => {
      const { code, text } = sayIn(step(tool), tool, NAMES.map(read[tool]).join("\n"), 14, FILES)
      expect(code).toBe(1)
      expect(text).toContain(`${tool} ended with 14`)
    })
  })
})
