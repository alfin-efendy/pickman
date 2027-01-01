---
id: ci-security-public/18
type: story
title: "Complexity and unused crates hold for Rust"
status: done
blocked_by: [14]
covers: [R16, R18]
areas: [quality/rust]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 18: Complexity and unused crates hold for Rust

## Outcome

A Rust function that is too complex fails Clippy, and a crate or a file that nothing uses fails the part `quality`. Demo path: add a dependency to a crate without using it, run `bun run check quality`, and read its name.

## Why

Rust is clean today, and the gate keeps it so. Spec: ci-security-public R16, R18.

## Interfaces

Consumes (exists at this ticket's base):
- `toolPath(name, versions)` in `tools/quality/install.ts` (from 06)
- The section "The part quality" in `AGENTS.md` (from 14)

Produces (exact, because 20 builds on it):
- The gate for unused crates and files of Rust in the part `quality`.
- The limit of 15 for cognitive complexity, which `42-rust-clippy` enforces.

## Acceptance criteria

- [ ] AC1 Given a function with a cognitive complexity of 16, in the product code or in a test, then `42-rust-clippy` fails and names its place. One with 15 passes. Verify: a test in a copy of the repository.
- [ ] AC2 Given a crate that a manifest names and no code uses, then the check fails and names both. Verify: a test.
- [ ] AC3 Given a Rust file that no module names, then the check fails and names it. Verify: a test.
- [ ] AC4 Given a machine without cargo-shear, then the check fails and names `bun tools/quality/install.ts`. Verify: a test.

## Test seam

Both checks as functions, run in a copy of the repository with a small workspace. `bun run check rust quality` passes on the repository as it is, and guards that nothing was broken.

## Edge cases to pin

- An empty file that a module names, as four are in the behaviour crate today, does not fail.
- cargo-shear changes no manifest: it only reports.

## Scope

Owns: the gate for unused crates, and the limit in the settings of Clippy.
Touches shared: `AGENTS.md`, with a paragraph of its own.
Out of scope: a limit for the length of a function.

## Hints (may be stale)

- The small workspace of the tests writes lints of its own, in `tools/check/sandbox.ts`.

## Open questions

None.
