---
id: ci-security-public/12
type: story
title: "Semgrep reads the code now, and CodeQL once it is public"
status: done
blocked_by: [11]
covers: [R25, R26]
areas: [workflows/code-scan]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 12: Semgrep reads the code now, and CodeQL once it is public

## Outcome

A pull request with a new finding of Semgrep fails. The job for CodeQL stands ready and starts by itself once the repository is public. Demo path: in a throwaway clone, commit a call of `eval` with an argument in a TypeScript file. Run the command of the job against the commit before it, and see it fail.

## Why

Semgrep is the only scanner of code that works while the repository is private. Spec: ci-security-public R25, R26.

## Interfaces

Consumes (exists at this ticket's base):
- The workflow `security` in `security.yml` (from 10)
- `bun tools/ci/plan.ts --workflow security` (from 10)
- The jobs Secrets and Workflows of `security.yml`, which run every time. (from 11)
- The group `tools` in `versions.json` (from 06)

Produces (exact, because 19 and 20 build on it):
- The jobs Semgrep and CodeQL of `security.yml`. The second is selected only when the repository is public.

## Acceptance criteria

- [ ] AC1 Given a pull request with a new finding, then Semgrep fails and names it, and no finding of the base. Verify: the command of the job in a throwaway clone with two commits.
- [ ] AC2 Given a push to `main`, a Saturday or a run by hand, then Semgrep lists every finding and the job passes. Verify: the command of the job, and `workflows.test.ts` for its condition.
- [ ] AC3 The command names `p/default`, `p/typescript`, `p/rust` and `--metrics=off`, and leaves out `detect-non-literal-regexp`. The image comes from `versions.json` with its digest, and no rule stands in the repository. Verify: `workflows.test.ts`.
- [ ] AC4 Given a private repository, then CodeQL is skipped and the gate passes. Given a public one, it is selected for TypeScript, Rust and the workflows, and the gate fails when it was skipped. Verify: tests of Plan and of the gate.
- [ ] AC5 The job for CodeQL is the only one with a permission of its own, `security-events: write`, and the only one that uses an action outside `actions/`, which is `github/codeql-action`. Verify: `workflows.test.ts`.
- [ ] AC6 Given rules that cannot be loaded, then the job of Semgrep fails. Verify: a run without network.

## Test seam

Plan and the gate with made-up facts, `workflows.test.ts`, and the command line of Semgrep in a throwaway clone.

## Edge cases to pin

- CodeQL cannot run before the repository is public. Its first run belongs to the spec `public-repository`, and the report of this ticket says so.
- The base of the pull request is not in the checkout: the job fetches it, and fails when it cannot.

## Scope

Owns: the jobs Semgrep and CodeQL.
Touches shared: `security.yml`, `workflows.test.ts` and `tools/ci/plan.ts`, after 10 and 11.
Out of scope: what a finding of CodeQL blocks, which a ruleset of the public repository settles.

## Open questions

None.
