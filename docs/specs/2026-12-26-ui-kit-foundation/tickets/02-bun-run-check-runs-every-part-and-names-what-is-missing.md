---
id: ui-kit-foundation/02
type: story
title: "`bun run check` runs every part and names what is missing"
status: done
blocked_by: [01]
covers: [R3, R5, R6]
areas: [check, versions]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 02: `bun run check` runs every part and names what is missing

## Outcome

One command says whether the repository is sound. It runs the parts `design`, `web`, `flutter` and `rust`, and lists each failure with its file and its reason. A missing tool is a failure too. Demo path: change one letter in a generated file, run `bun run check`, and read which file is stale and which command mends it.

## Why

Every later ticket proves itself with this command, on the user's machine and on GitHub. Spec: ui-kit-foundation R3, R5, R6. `research/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `bun run generate` (from 01)
- The packages `@pickman/svelte`, `pickman`, `pickman-tokens`, `pickman-behavior` and `pickman-egui` and the three galleries (from 01)
- `AGENTS.md` (from 01)

Produces (exact, because 17 tickets build on it):
- `bun run check [design|web|flutter|rust]` ends with exit code 0, or with a list of failures, each with its place and its reason. With a part behind it, it runs that part only and says so. It runs `cargo clippy` and every test in `tools/`, in the packages and in the galleries, with the browser tests of `web/gallery` in Playwright. A new test is found by itself.
- A check is one file in `tools/check/checks/` that exports `part` and `run()`. `run()` returns `{ failures: [{ place, reason }], notes: [text] }`. A note is printed under its part and does not change the exit code. The command finds the checks by their folder and runs those of a part in the order of their file names.
- `versions.json` holds the exact versions of Bun (1.5.0), Flutter (3.50.4), Rust (1.101.0), Playwright (1.66.1) and its browsers, and the oldest (5.46.4) and the newest Svelte (5.63.0). Every check and every workflow reads them from there.
- The commands `bun run pictures`, `bun run compare` and `bun run release` start one file each in `tools/commands/`. Without that file, a command answers "Not built yet." with exit code 2.
- `bun run gallery <web|flutter|egui> [page]` hands the page and the choices `--mode`, `--accent`, `--motion` and `--device` to `open(page, choices)` in `tools/gallery/<platform>.ts`. An accent is `black-and-white`, `sky`, `violet`, `green`, `amber` or `red`. Without that file it answers "Not built yet." with exit code 2.
- Every dependency and development tool of this plan is in the lock files: the formatters and type checks, Vite, Playwright, the lint of `DESIGN.md`, the oldest Svelte beside the newest, `integration_test`, eframe, egui_kittest and serde_json. A later ticket adds none.

## Acceptance criteria

- [ ] AC1 Given a clean checkout and all tools, when `bun install --frozen-lockfile` and then `bun run check` run, then the install leaves the lock files unchanged, and the check names the four parts and ends with exit code 0. Verify: the output of both commands in a fresh clone of the branch, in the pull request.
- [ ] AC2 Given one changed letter in a generated file, then the check fails and names that file and `bun run generate`. Files are compared byte by byte. Verify: a test of the freshness check in a temporary copy.
- [ ] AC3 Given a file that Prettier, `dart format` or rustfmt would change, or a type error in one language, then the check fails and names the file. It looks only at files that git tracks, and leaves generated files and everything below `design/` and `docs/` as they are. Verify: one test for each language, and one with an unformatted file in `docs/specs/` that passes.
- [ ] AC4 Given a PATH without Flutter, then `bun run check` fails and names Flutter, and `bun run check web` passes. Verify: a test that runs both commands with a changed PATH.
- [ ] AC5 Given a tool with another version than `versions.json` says, then the check fails and names both versions. Verify: a test with a changed `versions.json`.
- [ ] AC6 Given a machine with no Node on its PATH, when `bun install` and `bun run check` run, then both end with exit code 0. Verify: a manual run with the folder of Node taken off the PATH, its output in the pull request.
- [ ] AC7 Given a test that fails in one language, then the check fails and names the test. Verify: one trial for each of TypeScript, Dart and Rust.
- [ ] AC8 Given a command without a file, then it answers "Not built yet." with exit code 2. Verify: a test of the entrance, with a name that no ticket ever fills.
- [ ] AC9 Given a checkout where the dependencies of this ticket are not installed yet, then every test of the check that calls a development tool either passes after `bun install --frozen-lockfile` or says which tool is missing, and none of them reports a tool breaking down with an empty reason. Verify: a run of the suite in a fresh clone before and after the install, with both outputs in the pull request.

## Test seam

The command itself, run against temporary copies of the repository with one fault each.

## Edge cases to pin

- A tool that starts and breaks down is a failure, never a skipped part.
- On Windows, Flutter is `flutter.bat`.
- The output of a part appears under the name of that part, also when parts run at the same time.

## Scope

Owns: the entrance of the check, formatting, types, the tests of each language, freshness, and the exact versions. Also, deliberately widened after ticket 01 merged: the repair of `tools/generate/rules/`, which ticket 01 left as an empty folder that git does not record, so that `bun run generate` throws in every fresh clone. The folder's absence means no rules, not a failure, and a test pins it.
Touches shared: the lock files and the manifests of all packages. After this ticket no ticket changes them for a new dependency.
Out of scope: rules for tokens (03), contracts (04), layers (08), pictures (09) and the coverage of components (27). The repair above adds no rule file: that stays ticket 03's.

## Hints (may be stale)

- On the user's machine Bun lies inside the folder of Node, `C:\nvm4w\nodejs`. To hide Node, take that folder off the PATH and call `bun.exe` by its full path.
- `bun run playwright test` works there and `bunx --bun playwright test` does not: its workers do not start.
- `svelte-check` with TypeScript 7 needs `contentMappers` in the tsconfig (`research/bun-without-node.md`).
- Playwright 1.66.1 fits Chromium 1260, which is already installed. Firefox and WebKit come with 09.

## Open questions

None.
