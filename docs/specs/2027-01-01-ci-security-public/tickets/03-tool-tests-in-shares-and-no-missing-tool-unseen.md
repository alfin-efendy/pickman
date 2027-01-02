---
id: ci-security-public/03
type: story
title: "The tool tests run in shares, and no missing tool goes unseen"
status: done
blocked_by: [02]
covers: [R3, R6]
areas: [check/web-tests, check/needs]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 03: The tool tests run in shares, and no missing tool goes unseen

## Outcome

The tests of `tools/` and of the web run in shares. On a machine that has to have every tool, a missing one is a failure. Demo path: run `PICKMAN_EVERY_TOOL=1 bun test tools/check/needs.test.ts` on a PATH without Cargo, and see the tests that need it fail.

## Why

A runner without Flutter or Rust skips tests today and is green all the same. Spec: ci-security-public R3, R6.

## Interfaces

Consumes (exists at this ticket's base):
- `splits?: true` in `Check` (from 02)
- `export type Share = { index: number; count: number }` (from 02)
- `testNeeding` in `tools/check/needs.ts` (existing).

Produces (exact, because 08 builds on it):
- `23-web-tests` can be split.
- `PICKMAN_EVERY_TOOL=1` in the environment makes a test fail when the tool or the package that it needs is missing.

## Acceptance criteria

- [ ] AC1 Given three shares of `23-web-tests`, then together they hold every test file that the whole run holds, and none twice. Verify: a test that compares the lists.
- [ ] AC2 Given `PICKMAN_EVERY_TOOL=1` and a missing tool, then a test written with `testNeeding` fails, and its message names the tool. Verify: a test in `tools/check/needs.test.ts`.
- [ ] AC3 Given `PICKMAN_EVERY_TOOL=1` and no `@google/design.md` below `node_modules`, then the test that needs it fails and names the package. Verify: a test in a copy of the repository.
- [ ] AC4 `AGENTS.md` names the variable beside `testNeeding`. Verify: review of the text.

## Test seam

`bun test` in a copy of the repository, as the tests of `testNeeding` work today. They guard that a test is still skipped without the variable.

## Edge cases to pin

- A test for another system or another browser is still skipped with the variable. So is one that needs the distribution `my-ubuntu`, which belongs to Windows.
- A value other than `1` changes nothing.

## Scope

Owns: the check of the tool tests, and `testNeeding`.
Touches shared: `AGENTS.md`, in its section about the check.
Out of scope: setting the variable on GitHub (08).

## Open questions

None.
