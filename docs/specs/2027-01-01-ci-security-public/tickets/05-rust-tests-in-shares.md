---
id: ci-security-public/05
type: story
title: "The Rust tests run in shares"
status: done
blocked_by: [02]
covers: [R3, R4]
areas: [check/rust-tests]
size: S
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 05: The Rust tests run in shares

## Outcome

The tests of the Rust workspace run in shares, and the join proves every case and every sweep of egui. Demo path: run both shares of `43-rust-tests`, keep the records of each, and run `bun run check rust --join <folder>`.

## Why

The Rust tests are one of the long parts that a single runner cannot finish in time. Spec: ci-security-public R3, R4.

## Interfaces

Consumes (exists at this ticket's base):
- `splits?: true` in `Check` (from 02)
- `export type Share = { index: number; count: number }` (from 02)
- `bun run check [part…] --join <folder>` (from 02)

Produces (exact, because 20 builds on it):
- `43-rust-tests` can be split.

## Acceptance criteria

- [ ] AC1 Given two shares of `43-rust-tests`, then together they hold every test that the whole run holds, the tests in the documentation too, and none twice. Verify: a test that compares the lists that Cargo gives.
- [ ] AC2 Given the shares, then each of the sweeps `rest`, `size` and `leaks` belongs to one share as a whole. Verify: the same test.
- [ ] AC3 Given the records of two real shares, when `bun run check rust --join <folder>` runs, then it ends with 0. Without the share that held the sweeps it ends with 1 and names them. Verify: both runs, with their output in the pull request.
- [ ] AC4 Given a crate that does not compile, then the share that needs it fails and names the error. Verify: a test in a copy of the repository.

## Test seam

The check of the Rust tests, run in a copy of the repository with a small workspace.

## Edge cases to pin

- All cases and sweeps come from one test program, that of the gallery. A split by crate puts them into one share, and the spec allows that.
- The two shares of one machine use the same `target` folder, and a worktree never uses that of another.

## Scope

Owns: the check of the Rust tests.
Touches shared: none.
Out of scope: Clippy, which is not split, and the number of shares on GitHub (20).

## Open questions

None.
