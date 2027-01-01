import { afterAll, describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { readJobs } from "./jobs"
import { argumentsOf, plan, planSecurity, type Facts, type Plan, type SecurityPlan } from "./plan"
import { TRIAL_CHECKS } from "./checks-of-a-test"
import { gate } from "./gate"

const jobs = readJobs()
const decide = (facts: Partial<Facts>, checks = TRIAL_CHECKS): Plan =>
  plan({ event: "pull_request", private: true, ...facts }, jobs, checks)

/** The names of the jobs that run. */
const running = (decided: Plan) =>
  Object.entries(decided.jobs)
    .filter(([, job]) => job.run)
    .map(([name]) => name)
    .sort()

const STATIC = [
  ...["10-design-versions", "11-design-generated", "12-design-md", "13-design-contracts"],
  ...["21-web-format", "22-web-types", "25-web-layers", "28-web-options"],
  ...["30-flutter-versions", "31-flutter-format", "32-flutter-analyze", "34-flutter-layers"],
  ...["40-rust-versions", "41-rust-format", "44-rust-layers", "47-rust-options"],
  ...["50-quality-duplicates", "55-quality-rust-unused"],
]

const EVERYTHING = {
  jobs: {
    static: { run: true, checks: STATIC, shares: ["1/1"] },
    tools: { run: true, checks: ["20-web-versions", "23-web-tests"], shares: ["1/1"] },
    browser: { run: true, checks: ["24-web-browser"], shares: ["1/2", "2/2"] },
    flutter: { run: true, checks: ["33-flutter-tests"], shares: ["1/1"] },
    rust: { run: true, checks: ["42-rust-clippy", "43-rust-tests"], shares: ["1/1"] },
    pictures: { run: true, checks: ["26-web-pictures", "35-flutter-pictures"], shares: ["1/1"] },
    "pictures-egui": { run: false, checks: [], shares: [] },
    rest: { run: false, checks: [], shares: [] },
  },
  join: ["web", "flutter", "rust"],
} satisfies Plan

describe("a pull request, by the paths it changes", () => {
  test("only below docs/specs/ runs the part design and nothing else", () => {
    const decided = decide({ changed: ["docs/specs/a/spec.md", "docs/specs/a/tickets/01.md"] })
    expect(running(decided)).toEqual(["static"])
    expect(decided.jobs["static"]!.checks).toEqual(STATIC.slice(0, 4))
    expect(decided.join).toEqual([])
  })

  test.each(["docs/specs/a/contracts/button.json", "docs/specs/a/mockups/b/c.png"])(
    "a change of %s selects everything",
    (path) => {
      expect(decide({ changed: ["docs/specs/a/spec.md", path] })).toEqual(EVERYTHING)
    },
  )

  test("a file that is only called contracts below docs/specs/ is no folder of that name", () => {
    expect(running(decide({ changed: ["docs/specs/a/contracts.md"] }))).toEqual(["static"])
  })

  test.each([
    ["web", "web/svelte/src/button/button.svelte", ["browser", "pictures", "static", "tools"]],
    ["flutter", "flutter/pickman/lib/pickman.dart", ["flutter", "pictures", "static", "tools"]],
    ["rust", "rust/crates/egui/src/lib.rs", ["rust", "static", "tools"]],
  ])("only below %s/ runs Static, Tool tests and the jobs of that platform", (platform, path, ran) => {
    const decided = decide({ changed: [path, "docs/specs/a/spec.md"] })
    expect(running(decided)).toEqual(ran)
    expect(decided.jobs["static"]!.checks).toEqual(STATIC)
    expect(decided.jobs["tools"]!.checks).toEqual(["20-web-versions", "23-web-tests"])
    expect(decided.join).toEqual([platform as "web"])
  })

  test.each([
    ["web", "26-web-pictures"],
    ["flutter", "35-flutter-pictures"],
  ])("the pictures of a change in %s/ are those of that platform alone", (platform, check) => {
    expect(decide({ changed: [`${platform}/a`] }).jobs["pictures"]!.checks).toEqual([check])
  })

  test.each([
    [["rust/Cargo.toml", "web/svelte/package.json"]],
    [["design/tokens.json"]],
    [["web/a", "tools/check/run.ts"]],
    [["docs/components/button.md"]],
    [["AGENTS.md"]],
    [["webs/a"]],
  ])("a change of %p selects everything", (changed) => {
    expect(decide({ changed })).toEqual(EVERYTHING)
  })

  test("a file that moved from rust/ to docs/specs/ counts as a change in both", () => {
    const decided = decide({ changed: ["rust/notes.md", "docs/specs/a/notes.md"] })
    expect(running(decided)).toEqual(["rust", "static", "tools"])
    expect(decided.jobs["static"]!.checks).toEqual(STATIC)
  })

  test.each([[undefined], [[]]])("without a changed path (%p), everything is selected", (changed) => {
    expect(decide({ changed })).toEqual(EVERYTHING)
  })
})

describe("the other events", () => {
  test("a push runs Static and only builds the Rust workspace", () => {
    const decided = decide({ event: "push", changed: ["docs/specs/a/spec.md"] })
    expect(running(decided)).toEqual(["rust", "static"])
    expect(decided.jobs["static"]!.checks).toEqual(STATIC)
    expect(decided.jobs["rust"]).toEqual({ run: true, checks: [], shares: ["1/1"] })
    expect(decided.join).toEqual([])
  })

  test("a run by hand selects everything, whatever changed", () => {
    expect(decide({ event: "workflow_dispatch", changed: ["web/a"] })).toEqual(EVERYTHING)
  })

  test("an event that nobody knows selects everything", () => {
    expect(decide({ event: "merge_group", changed: ["web/a"] })).toEqual(EVERYTHING)
  })
})

describe("the pictures of egui", () => {
  const egui = { run: true, checks: ["45-rust-pictures"], shares: ["1/1"] }

  test.each(["pull_request", "workflow_dispatch"])("once public, %s selects them", (event) => {
    expect(decide({ event, private: false }).jobs["pictures-egui"]).toEqual(egui)
  })

  test.each(["pull_request", "workflow_dispatch"])("while private, %s does not", (event) => {
    expect(decide({ event, private: true }).jobs["pictures-egui"]!.run).toBe(false)
  })

  test("a push does not, once public either", () => {
    expect(decide({ event: "push", private: false }).jobs["pictures-egui"]!.run).toBe(false)
  })

  test("a change in web/ does not", () => {
    expect(decide({ private: false, changed: ["web/a"] }).jobs["pictures-egui"]!.run).toBe(false)
  })
})

describe("a check that jobs.json does not name", () => {
  const trial = [...TRIAL_CHECKS, { name: "60-web-trial", part: "web" as const }]

  test("is put into the job Rest", () => {
    expect(decide({}, trial).jobs["rest"]).toEqual({ run: true, checks: ["60-web-trial"], shares: ["1/1"] })
  })

  test("of one platform does not run for a change of another", () => {
    expect(decide({ changed: ["rust/a"] }, trial).jobs["rest"]!.run).toBe(false)
  })

  test("that writes records has its part in the join", () => {
    const writer = { name: "60-flutter-trial", part: "flutter" as const, records: "writes" as const }
    const checks = [...TRIAL_CHECKS.filter((check) => check.name !== "33-flutter-tests"), writer]
    expect(decide({ changed: ["flutter/a"] }, checks).join).toEqual(["flutter"])
  })

  test("that reads records is not put into Rest", () => {
    const reader = { name: "60-web-trial", part: "web" as const, records: "reads" as const }
    expect(decide({}, [...TRIAL_CHECKS, reader]).jobs["rest"]!.run).toBe(false)
  })
})

test.each([
  [true, ["1/2", "2/2"]],
  [false, ["1/3", "2/3", "3/3"]],
])("a job is split into its number of shares, with private %p", (hidden, shares) => {
  const split = { browser: { checks: ["24-web-browser"], shares: { private: 2, public: 3 } } }
  const decided = plan({ event: "pull_request", private: hidden }, split, TRIAL_CHECKS)
  expect(decided.jobs["browser"]!.shares).toEqual(shares)
})

// On the runners of a public repository, for an answer within 10 minutes.
test.each([
  ["tools", ["1/3", "2/3", "3/3"]],
  ["browser", ["1/6", "2/6", "3/6", "4/6", "5/6", "6/6"]],
  ["flutter", ["1/1"]],
  ["rust", ["1/1"]],
])("once public, the job %s of this repository has its shares", (job, shares) => {
  expect(decide({ private: false }).jobs[job]!.shares).toEqual(shares)
})

describe("the checks of one share of a job", () => {
  const checks = ["42-rust-clippy", "24-web-browser"]
  const of = (share: string) => argumentsOf(checks, share, TRIAL_CHECKS)

  test("one share runs every check whole", () => {
    expect(of("1/1")).toEqual([
      ["--only", "42-rust-clippy"],
      ["--only", "24-web-browser"],
    ])
  })

  test("a check that cannot be split runs in the first share", () => {
    expect(of("1/2")).toEqual([
      ["--only", "42-rust-clippy"],
      ["--only", "24-web-browser", "--shard", "1/2"],
    ])
  })

  test("and in no other", () => {
    expect(of("2/2")).toEqual([["--only", "24-web-browser", "--shard", "2/2"]])
  })
})

describe("the job Dependencies of security.yml", () => {
  const runs = (facts: Partial<Facts>) =>
    planSecurity({ event: "pull_request", private: true, ...facts }).jobs["dependencies"]!.run

  test.each([
    "bun.lock",
    "flutter/gallery/pubspec.lock",
    "rust/Cargo.lock",
    "package.json",
    "web/svelte/package.json",
    "flutter/pickman/pubspec.yaml",
    "rust/crates/egui/Cargo.toml",
    "osv-scanner.toml",
    "rust/deny.toml",
    ".github/workflows/security.yml",
  ])("runs for a change of %s, in a pull request and in a push", (path) => {
    expect(runs({ changed: ["docs/a.md", path] })).toBe(true)
    expect(runs({ event: "push", changed: [path, "docs/a.md"] })).toBe(true)
  })

  test.each([
    "rust/crates/egui/src/lib.rs",
    ".github/workflows/ci.yml",
    // A name that only ends or begins like one of them.
    "docs/package.json.md",
    "web/my-package.json",
    "docs/osv-scanner.toml",
  ])("does not run for a change of %s alone", (path) => {
    expect(runs({ changed: [path] })).toBe(false)
    expect(runs({ event: "push", changed: [path] })).toBe(false)
  })

  test.each(["schedule", "workflow_dispatch", "merge_group"])("runs for %s, whatever changed", (event) => {
    expect(runs({ event, changed: ["docs/a.md"] })).toBe(true)
  })

  test.each([[undefined], [[]]])("runs when the changed paths are %p", (changed) => {
    expect(runs({ changed })).toBe(true)
    expect(runs({ event: "push", changed })).toBe(true)
  })

  test("may be skipped only when Plan said so", () => {
    const skipped = { plan: { result: "success" }, dependencies: { result: "skipped" } }
    const facts = { event: "pull_request", private: true }
    expect(gate(planSecurity({ ...facts, changed: ["docs/a.md"] }), skipped).passed).toBe(true)
    expect(gate(planSecurity({ ...facts, changed: ["rust/Cargo.lock"] }), skipped).passed).toBe(false)
  })
})

describe("the job CodeQL of security.yml", () => {
  const EVENTS = ["pull_request", "push", "schedule", "workflow_dispatch"]
  const skipped = { plan: { result: "success" }, codeql: { result: "skipped" } }
  /** The plan of a run, without the other job. */
  const of = (event: string, hidden: boolean) => {
    const decided = planSecurity({ event, private: hidden, changed: ["docs/a.md"] })
    return { jobs: { codeql: decided.jobs["codeql"] } }
  }

  test.each(EVENTS)("is skipped while private, and the gate passes after %s", (event) => {
    expect(of(event, true).jobs.codeql).toEqual({ run: false })
    expect(gate(of(event, true), skipped).passed).toBe(true)
  })

  test.each(EVENTS)("runs once public, and the gate fails when it was skipped after %s", (event) => {
    expect(of(event, false).jobs.codeql).toEqual({ run: true })
    expect(gate(of(event, false), skipped)).toEqual({
      passed: false,
      faults: ["codeql was skipped, although Plan selected it."],
    })
  })
})

describe("bun tools/ci/plan.ts", () => {
  const folder = mkdtempSync(join(tmpdir(), "pickman-plan-"))
  afterAll(() => rmSync(folder, { recursive: true, force: true }))
  const run = (...args: string[]) => {
    const done = Bun.spawnSync([process.execPath, join(import.meta.dir, "plan.ts"), ...args])
    return { code: done.exitCode, out: done.stdout.toString(), err: done.stderr.toString() }
  }
  const printed = (...args: string[]) => JSON.parse(run(...args).out) as Plan
  const pull = ["--event", "pull_request", "--private", "true"]

  test("reads one changed path in each line", () => {
    const file = join(folder, "changed")
    writeFileSync(file, "flutter/a\r\ndocs/specs/b\n\n")
    const decided = printed(...pull, "--changed", file)
    expect(decided.join).toEqual(["flutter"])
    expect(decided.jobs["flutter"]!.run).toBe(true)
    expect(decided.jobs["browser"]!.run).toBe(false)
  })

  test("selects everything for a file that cannot be read", () => {
    expect(printed(...pull, "--changed", join(folder, "none")).join).toEqual(["web", "flutter", "rust"])
  })

  test("selects everything without --changed", () => {
    expect(printed(...pull).join).toEqual(["web", "flutter", "rust"])
  })

  test("decides on the jobs of security.yml with --workflow security", () => {
    const file = join(folder, "security")
    writeFileSync(file, "web/a.ts\n")
    const decided = (...args: string[]) =>
      JSON.parse(run("--workflow", "security", ...args).out) as SecurityPlan
    const codeql = { run: false }
    expect(decided(...pull, "--changed", file)).toEqual({ jobs: { dependencies: { run: false }, codeql } })
    expect(decided(...pull)).toEqual({ jobs: { dependencies: { run: true }, codeql } })
  })

  test("ends with 2 for a workflow that it does not plan", () => {
    expect(run("--workflow", "ios", ...pull)).toMatchObject({ code: 2, out: "" })
  })

  test.each([[["--private", "true"]], [["--event", "push"]], [["--event", "push", "--private", "yes"]]])(
    "ends with 2 and prints no plan for %p",
    (args) => {
      expect(run(...args)).toMatchObject({ code: 2, out: "" })
    },
  )
})
