---
id: ci-security-public/01
type: story
title: "One check runs alone, and every check says its seconds"
status: done
blocked_by: []
covers: [R1, R2, R5]
areas: [check/runner]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 01: One check runs alone, and every check says its seconds

## Outcome

A person runs one check by its name and sees how long each check takes. The check has a fifth part, `quality`, which is still empty. Demo path: run `bun run check --only 21-web-format`, see one line with its seconds, then run `bun run check quality` and read that it has no check yet.

## Why

This is the first step of every later split: nobody knows today how long one check takes. Spec: ci-security-public R1, R2, R5.

## Interfaces

Consumes (exists at this ticket's base):
- `check()` in `tools/check/run.ts` and the list `PARTS` in `tools/check/types.ts` (existing).

Produces (exact, because 02 and 14 build on it):
- `bun run check --only <check>` runs one check, named as its file without `.ts`.
- `export const PARTS = ["design", "web", "flutter", "rust", "quality"] as const`

## Acceptance criteria

- [ ] AC1 Given a trial check that waits two seconds, when the check runs, then its line names at least 2 seconds beside the name. Verify: a test of `check()` with a trial check.
- [ ] AC2 Given `--only 21-web-format`, then that check alone runs, and the exit code is 0 or 1 as it is for a part. Verify: a test of `check()` with two trial checks.
- [ ] AC3 Given `--only` with a check that does not exist, or `--only` together with a part, then the command ends with 2 and names the fault, and no check runs. Verify: a test of `check()`.
- [ ] AC4 Given `bun run check quality`, then the command ends with 0 and says that this part has no check yet. Without a part it runs all five. Verify: a test of `check()`, and the output of both commands.
- [ ] AC5 `AGENTS.md` describes `--only` and the five parts. Verify: the test of `AGENTS.md`, which asks for the name of each part.

## Test seam

`check()` with trial checks in a copy of the repository, as its tests work today.

## Edge cases to pin

- The parts run side by side, and a check of pictures waits while others work. The seconds are those from its start to its end, and with `--only` nothing else counts into them.
- A check that breaks down still gets its seconds.

## Scope

Owns: the entrance of the check.
Touches shared: `AGENTS.md`, in its sections about the commands and the check.
Out of scope: shares and the join (02), and the checks of `quality` (14 to 18).

## Hints (may be stale)

- The words "four parts" stand in `tools/check/run.ts`, `tools/check/index.ts`, `tools/check/run.test.ts`, `tools/repository/agents.test.ts` and `AGENTS.md`.

## Open questions

None.
