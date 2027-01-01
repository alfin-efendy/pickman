---
id: ci-security-public/20
type: task
title: "The gates hold on GitHub within 30 minutes"
status: ready-for-agent
blocked_by: [04, 05, 12, 15, 16, 17, 18]
covers: [R13, SC1, SC2, SC3, SC4]
areas: [ci/shares]
size: M
risk: medium
human_gate: apply
runs: main-checkout
tracker_key: ""
tracker_url: ""
pr: ""
---

# 20: The gates hold on GitHub within 30 minutes

## Outcome

Trial pull requests show that both gates turn red for the right reason. Three runs in a row answer within 30 minutes. `jobs.json` holds the numbers of shares that do it.

## Why

Only real runs show that the gates and the time are what the owner asked for. Spec: ci-security-public R13, SC1 to SC4.

## Interfaces

Consumes (exists at this ticket's base):
- `33-flutter-tests` can be split. (from 04)
- `43-rust-tests` can be split. (from 05)
- `tools/ci/jobs.json` (from 07)
- The workflow `ci` in `ci.yml` (from 08)
- The workflow `security` in `security.yml` (from 10)
- The jobs Semgrep and CodeQL of `security.yml` (from 12)
- The gate for the lint and the complexity of TypeScript (from 15)
- The gates for the complexity and for the unused code of Dart (from 16)
- The gate for unused TypeScript and Svelte code (from 17)
- The gate for unused crates and files of Rust (from 18)

Produces (exact):
- The final numbers of shares for a private repository, and the worked-out ones for a public one, in `jobs.json`.

## Acceptance criteria

- [ ] AC1 Given three trial pull requests, one with a broken browser test, one with a copy of 10 lines of product code and one with an export that nothing uses, then "CI Gate" is red in each, and the log names the fault. Verify: the three runs on GitHub.
- [ ] AC2 Given a trial pull request with a made-up secret, then "Security Gate" is red and the log does not show the value. Verify: the run, and a search of its log for the value.
- [ ] AC3 Given a trial pull request with a dependency version that has a published vulnerability, then "Security Gate" is red and names the advisory. Verify: the run.
- [ ] AC4 Given three trial pull requests in a row that change `design/` without a fault, then "CI Gate" is green at most 30 minutes after the start of each run. Verify: the times that GitHub gives for the three runs.
- [ ] AC5 Given one of those runs, then both workflows together use at most 130 billed Linux minutes. Verify: the sum of the minutes of their jobs, each rounded up.
- [ ] AC6 `jobs.json` holds the smallest numbers of shares that keep AC4 and AC5, and for a public repository the numbers worked out for 10 minutes from the printed seconds. Verify: the calculation in the pull request that changes them.

## Test seam

No new test: real runs on GitHub, and the test that refuses a wrong `jobs.json`.

## Edge cases to pin

- Everything here comes after the pull request of this epic is merged, because only a run of `main` saves the caches. The change of `jobs.json` comes through a small pull request of its own, which the user merges.
- The user says yes before anything is pushed. All runs together use about 670 minutes, which is about $4 of the $12 of a month.
- The trials are kept cheap. The made-up secret stands in a file below `docs/specs/`, the vulnerable version in the lock file of one platform, and the three faults of AC1 in `web/`.
- No numbers of shares keep both 30 minutes and 130 minutes. Then the work stops, and the user decides which limit gives way.
- A test fails only on a runner: it is mended, and never run again until it passes.
- Every trial pull request is closed without a merge, and its branch is deleted.

## Scope

Owns: the numbers of shares, and the trial pull requests.
Touches shared: none.
Out of scope: the answer within 10 minutes, which the spec `public-repository` measures.

## Open questions

None.
