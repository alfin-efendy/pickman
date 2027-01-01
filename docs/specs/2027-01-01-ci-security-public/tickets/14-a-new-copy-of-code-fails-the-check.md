---
id: ci-security-public/14
type: story
title: "A new copy of code fails the check"
status: done
blocked_by: [01, 06]
covers: [R5, R15, R19]
areas: [quality/duplicates]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 14: A new copy of code fails the check

## Outcome

The part `quality` has its first gate: code that is copied within the product code fails, and the copies of today pass. Demo path: copy ten lines of a component into another one, run `bun run check quality`, and read both places.

## Why

It is the first gate of the part, and sets how all later ones look and how a finding is accepted. Spec: ci-security-public R5, R15, R19.

## Interfaces

Consumes (exists at this ticket's base):
- `export const PARTS = ["design", "web", "flutter", "rust", "quality"] as const` (from 01)
- `bun tools/quality/install.ts` (from 06)
- `toolPath(name, versions)` in `tools/quality/install.ts` (from 06)

Produces (exact, because 15, 16, 17 and 18 build on it):
- `productCode(root: string, endings: string[]): string[]` in `tools/quality/product.ts` gives the tracked files of the product code, as the spec defines it, with paths relative to the root.
- A gate is one check in `tools/check/checks/`, from `50` to `59`, that exports `part = "quality"`.
- The section "The part quality" in `AGENTS.md`, with one paragraph for each gate and the rule for accepting a finding.

## Acceptance criteria

- [ ] AC1 Given a new copy of 5 lines and 70 tokens in the product code, then the check fails and names both places. Verify: a test in a copy of the repository, for TypeScript, Svelte, Dart and Rust.
- [ ] AC2 Given the repository as it is, then the check passes, because the baseline names the copies of today. Verify: `bun run check quality`.
- [ ] AC3 Given the same copy in a test, in a generated file, below `docs/` or below `design/`, then the check passes. Verify: a test.
- [ ] AC4 Given lines added above a recorded copy, then the check still passes. Verify: a test.
- [ ] AC5 Given a machine without jscpd, then the check fails and names `bun tools/quality/install.ts`. Verify: a test.
- [ ] AC6 `AGENTS.md` says how a finding is accepted, and that a new entry in a baseline is explained in the pull request. Verify: review of the text.

## Test seam

The check as a function, run in a copy of the repository that holds one new copy of code.

## Edge cases to pin

- The baseline holds no path of one machine, and is the same on Windows, macOS and Linux.
- A recorded copy that somebody takes away does not fail the check.
- jscpd reads nothing because of a wrong setting: that is a failure and no pass.

## Scope

Owns: the gate for copies, `.jscpd.json` with its baseline, and the definition of product code in the tools.
Touches shared: `AGENTS.md`, with a new section.
Out of scope: taking today's 39 copies away, and the other gates (15 to 18).

## Hints (may be stale)

- The measured command line stands in `research/baseline.md`, under "Commands".
- `tools/check/tracked.ts` already knows tracked and generated files. `tools/check/sandbox.ts` copies a fixed list of files, without the new ones in the root.

## Open questions

None.
