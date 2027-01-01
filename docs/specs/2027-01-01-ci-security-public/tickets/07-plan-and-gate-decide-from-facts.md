---
id: ci-security-public/07
type: task
title: "Plan and gate decide from facts"
status: done
blocked_by: [02]
covers: [R8, R9, R10, R11, R12]
areas: [ci/decisions]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 07: Plan and gate decide from facts

## Outcome

Two small programs decide which jobs a run needs and whether it passed. They can be called and tested on any machine.

## Why

A wrong decision here makes a gate green although a test never ran. Spec: ci-security-public R8 to R12.

## Interfaces

Consumes (exists at this ticket's base):
- `splits?: true` in `Check` (from 02)
- `records?: "writes" | "reads"` in `Check` (from 02)

Produces (exact, because 08, 10 and 20 build on it):
- `tools/ci/jobs.json`: `{ "<job>": { "parts"?: Part[], "checks"?: string[], "shares"?: { "private": number, "public": number } } }`
- `bun tools/ci/plan.ts --event <event> --private <true|false> [--changed <file>]` prints `{ "jobs": { "<job>": { "run": boolean, "checks": string[], "shares": string[] } }, "join": Part[] }`. The file holds one changed path in each line, and both paths of a moved file. `shares` holds entries such as `1/2`.
- `bun tools/ci/gate.ts --plan <json> --results <json>` prints `{ "passed": boolean, "faults": string[] }` and ends with 0 or 1. The results are those that GitHub gives a job about the jobs it needs.

## Acceptance criteria

- [ ] AC1 Given a pull request, then each row of the table in R8 selects what the table says. A change in `rust/` and `web/` together selects everything. Verify: a test for each row.
- [ ] AC2 Given no `--changed`, or a file that cannot be read, then everything is selected. Verify: a test.
- [ ] AC3 Given the event `push`, then only Static and the build of the Rust workspace are selected. Given `workflow_dispatch`, everything is. Verify: a test for each event.
- [ ] AC4 Given a job that failed, was cancelled, or was skipped although Plan selected it, then the gate does not pass and names the job. A job that was skipped and not selected counts as passed. Verify: a test for each case.
- [ ] AC5 Given a check that `jobs.json` does not name, then Plan puts it into the job Rest. Verify: a test with a trial check.
- [ ] AC6 Given a check in two jobs, a name that is no check, or more than one share in a job without a check that can be split, then a test refuses `jobs.json`. Verify: that test with three made-up files.
- [ ] AC7 Given a change in `flutter/` only, then `join` holds `flutter` and no other part. Verify: a test.

## Test seam

Both programs as functions, called with made-up facts. No test asks GitHub.

## Edge cases to pin

- A file that moved from `rust/` to `docs/specs/` counts as a change in both.
- A change in a folder `contracts/` or `mockups/` below `docs/specs/` selects everything, because tests read it.
- A check that cannot be split runs in the first share of its job.
- The checks that read records stand in no job. They belong to the join of the gate, and are not put into Rest.
- While the repository is private, the job for the pictures of egui is not selected.

## Scope

Owns: `tools/ci/`.
Touches shared: none.
Out of scope: the workflow that calls them (08), the decisions of `security.yml` (10), and the final numbers of shares (20). The first numbers are two for Browser and one for every other job.

## Open questions

None.
