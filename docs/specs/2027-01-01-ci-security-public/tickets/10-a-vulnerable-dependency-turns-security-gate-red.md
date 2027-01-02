---
id: ci-security-public/10
type: story
title: "A vulnerable dependency turns Security Gate red"
status: done
blocked_by: [06, 07, 08, 09]
covers: [R20, R21, R22, R28]
areas: [workflows/security]
size: M
risk: high
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 10: A vulnerable dependency turns Security Gate red

## Outcome

A second workflow watches the dependencies, and "Security Gate" gives its answer. Demo path: put Svelte 5.46.4 back into a trial copy of `bun.lock`, run the command of the job, and see it fail with the names of the advisories.

## Why

Nothing tells the owner today when a dependency has a known vulnerability. Spec: ci-security-public R20, R21, R22, R28.

## Interfaces

Consumes (exists at this ticket's base):
- The group `tools` in `versions.json` (from 06)
- `bun tools/ci/gate.ts --plan <json> --results <json>` (from 07)
- The workflow `ci` in `ci.yml` (from 08)
- The three lock files without a known vulnerability. (from 09)

Produces (exact, because 11, 12 and 20 build on it):
- The workflow `security` in `security.yml`, which ends in the job "Security Gate".
- `bun tools/ci/plan.ts --workflow security` decides which jobs of `security.yml` run. Its output has the form of the one for `ci.yml`, without checks and shares.
- The rule for each scanner: its job compares the download with `versions.json`, and fails when the tool does not name what it was given.

## Acceptance criteria

- [ ] AC1 `security.yml` starts for a pull request, for a push to `main`, every Saturday at 01:30 UTC and by hand. Verify: `workflows.test.ts`.
- [ ] AC2 Given a pull request that changes none of the files in R21, then Dependencies is skipped and the gate passes. Given a change of `rust/Cargo.lock`, a Saturday or a run by hand, then it runs. Verify: tests of Plan.
- [ ] AC3 Given a lock file with Svelte 5.46.4, then OSV-Scanner fails the job and names the advisories. Verify: the command of the job with a trial lock file, its output in the pull request.
- [ ] AC4 The four notices about unmaintained crates are accepted in `osv-scanner.toml`, each with its id, a reason and the date 2027-07-01. Verify: a test that reads the file, and the run of the scanner.
- [ ] AC5 Given a crate with the licence `GPL-3.0-only`, a crate from a git address, or a yanked version, then cargo-deny fails. Verify: three trial manifests, their output in the pull request.
- [ ] AC6 Given a scanner that gets no lock file, then its job fails. Verify: a test of the step that reads the output.
- [ ] AC7 No workflow names a secret or `pull_request_target`, and each has the token `contents: read`. Verify: `workflows.test.ts`.
- [ ] AC8 `AGENTS.md` describes the gate and how an advisory is accepted. Verify: review of the text.

## Test seam

Plan with made-up facts, `workflows.test.ts`, and the command lines of the two scanners with trial files.

## Edge cases to pin

- A crate with a choice of licences passes when one choice is on the list.
- cargo-deny reads no advisories, so that only one list of accepted ones exists.
- After its date, an accepted advisory fails again.
- A failed job prints the command line and the version of its tool.

## Scope

Owns: `security.yml` with its jobs Plan, Dependencies and "Security Gate", `osv-scanner.toml` and `rust/deny.toml`.
Touches shared: `workflows.test.ts` and `tools/ci/plan.ts`, both after the tickets that made them, and `AGENTS.md`.
Out of scope: secrets and workflows (11), unsafe code (12), and the settings of Dependabot (13, 19).

## Hints (may be stale)

- The command lines that were measured stand in `research/baseline.md`, under "Commands".

## Open questions

None.
