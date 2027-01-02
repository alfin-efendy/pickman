---
id: ci-security-public/08
type: story
title: "ci.yml answers each pull request with one gate"
status: done
blocked_by: [03, 06, 07]
covers: [R6, R7, R11, R12, R14]
areas: [workflows/ci]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 08: ci.yml answers each pull request with one gate

## Outcome

A pull request starts several jobs side by side, and "CI Gate" gives one answer. `check.yml` is gone. Demo path: open the draft pull request of this branch, and watch the jobs of the spec run and "CI Gate" turn green.

## Why

One job that runs every check in turn took 92 minutes. Spec: ci-security-public R6, R7, R11, R12, R14.

## Interfaces

Consumes (exists at this ticket's base):
- `PICKMAN_EVERY_TOOL=1` (from 03)
- `bash tools/pictures/setup-linux.sh [--with-libraries] [bun] [flutter] [browsers]` (from 06)
- `bun tools/quality/install.ts` (from 06)
- `bun tools/ci/plan.ts --event <event> --private <true|false> [--changed <file>]` (from 07)
- `bun tools/ci/gate.ts --plan <json> --results <json>` (from 07)
- `bun run check --only <check> --shard <i>/<n>` (from 02)
- `bun run check [part…] --join <folder>` (from 02)

Produces (exact, because 10 and 20 build on it):
- The workflow `ci` in `ci.yml`, which ends in the job "CI Gate".
- The caches that `main` saves and pull requests read.

## Acceptance criteria

- [ ] AC1 `ci.yml` starts for a pull request, for a push to `main` and by hand, and `check.yml` does not exist. A job that runs tests may take 45 minutes, and every other 20. Verify: `workflows.test.ts`.
- [ ] AC2 Given the draft pull request of this branch, then the jobs of the spec run side by side, and "CI Gate" is green after the join. Verify: the run on GitHub, linked in the report. The user allows the push first.
- [ ] AC3 Given a push to `main`, then Static runs and the Rust workspace is built with its tests, and no test runs. Verify: the test of Plan, and `workflows.test.ts` for the condition of each job.
- [ ] AC4 Given a job that fails, then its log ends with the one `bun run check` command that repeats it, with its share. Verify: a test of the step that prints it.
- [ ] AC5 Every job that runs a check sets `PICKMAN_EVERY_TOOL=1`, takes the Node of the image away and hides `GITHUB_ACTIONS`. Verify: `workflows.test.ts`.
- [ ] AC6 Given a job whose pictures are new or differ, then `new`, `accepted` and `difference` are offered as a download. Verify: `workflows.test.ts`.
- [ ] AC7 Only a run for `main` saves a cache. Verify: `workflows.test.ts`.
- [ ] AC8 `AGENTS.md` describes the jobs and the gate. It says that a run by hand on `main` is the complete check that a release waits for. Verify: review of the text.

## Test seam

`workflows.test.ts` reads the workflow as data. What only GitHub can show is shown by the run of the draft pull request.

## Edge cases to pin

- The records of a share cannot be downloaded: the join misses its cases, and the gate is red.
- "CI Gate" runs also when a job before it failed or was cancelled.
- A newer run of a branch cancels the older one, as today.
- A pull request from a fork gets the same jobs, because no job needs a secret or a variable of the repository.
- The job for the pictures of egui stands in the workflow and is not selected while the repository is private.
- All caches together stay below 10 GB.

## Scope

Owns: `ci.yml` and what its jobs share.
Touches shared: `workflows.test.ts`, which 10, 11 and 12 change after this ticket, and `AGENTS.md`, in its section about GitHub.
Out of scope: `pictures-egui.yml` and `ios.yml`, which stay as they are, the security jobs (10 to 12), and the final numbers of shares (20).

## Hints (may be stale)

- `check.yml` already has the steps for the disk, the tools, Rust and the Node of the image.
- The event of GitHub says whether the repository is private: `github.event.repository.private`.
- GitHub starts a workflow by hand only when its file is on `main`.
- Each push to a pull request costs up to 130 minutes of the month. Push when the local tests are green.

## Open questions

None.
