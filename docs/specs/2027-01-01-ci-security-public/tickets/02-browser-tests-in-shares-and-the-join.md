---
id: ci-security-public/02
type: story
title: "The browser tests run in shares, and a join proves every case"
status: done
blocked_by: [01]
covers: [R2, R3, R4]
areas: [check/shares, check/web-browser]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 02: The browser tests run in shares, and a join proves every case

## Outcome

The browser tests run in any number of shares, on one machine or on several. A join then proves that every case of the web has passed. Demo path: run both shares of `24-web-browser`, keep the records of each, and run `bun run check web --join <folder>`. Leave one share out, and the join names each case that is missing.

## Why

The browser tests are the first tests that several runners share, and the join keeps a lost share from passing unseen. Spec: ci-security-public R2, R3, R4.

## Interfaces

Consumes (exists at this ticket's base):
- `bun run check --only <check>` (from 01)
- The records of the cases below `build/cases/` and of the sweeps below `build/sweeps/`, and the seven checks that read them (existing).

Produces (exact, because 03, 04, 05, 07 and 08 build on it):
- `bun run check --only <check> --shard <i>/<n>` runs one of `n` shares of a check that can be split.
- `export type Share = { index: number; count: number }`, and `share?: Share` in `CheckInput`.
- `splits?: true` in `Check`, for a check that can be split.
- `records?: "writes" | "reads"` in `Check`. The checks `24-web-browser`, `33-flutter-tests` and `43-rust-tests` say `"writes"`. The seven checks that R4 names say `"reads"`.
- `bun run check [part…] --join <folder>` merges the records and runs the checks that read them. `<folder>` holds one folder for each share, of any name, with `cases/` and `sweeps/` in it as they stood below `build/`.

## Acceptance criteria

- [ ] AC1 Given the two shares of `24-web-browser`, then together they hold every browser test in every browser that the whole run holds, and none twice. Verify: a test that lists the tests of both shares and compares them with the list without shares.
- [ ] AC2 Given `--shard 0/2`, `--shard 3/2`, `--shard` without `--only`, or a check that cannot be split, then the command ends with 2 and names the fault. Verify: a test of `check()`.
- [ ] AC3 Given the records of two shares that hold every case together, when `bun run check web --join <folder>` runs, then it ends with 0, and only `29-web-cases` and `29-web-coverage` have run. Verify: a test with made-up records.
- [ ] AC4 Given records in which one case is missing, then the join ends with 1 and names the case. Verify: a test with made-up records.
- [ ] AC5 Given a case that one share recorded as passed and another as failed, then the join counts it as failed. Verify: a test with made-up records.
- [ ] AC6 Given a share without any test, then it passes with a note. Verify: a test with more shares than test files.
- [ ] AC7 `AGENTS.md` describes `--shard` and `--join`, with the layout of the folder. Verify: review of the text.

## Test seam

`check()` with made-up records in a copy of the repository. The split itself is tested at the list of tests that Playwright gives.

## Edge cases to pin

- Two shares write a file of the same name with different cases in it. The join merges them case by case, and never takes one file for the other.
- A share takes away what an earlier run wrote below `build/`, as the whole check does today. Who runs several shares in one checkout copies the records away after each.
- The join needs Bun and the repository, and no browser, Flutter or Rust.
- `--join` with a folder that does not exist ends with 2.

## Scope

Owns: the shares and the join in the runner of the check, and the check of the browser tests.
Touches shared: `AGENTS.md`, in its section about the check.
Out of scope: shares for the other three test checks (03, 04, 05), and how GitHub passes records on (08).

## Hints (may be stale)

- The browser tests take away `build/cases/web` before they start. Only `cases.spec.ts` writes records.
- `29-web-coverage` reads the records at the top of `build/cases/web`, and `29-web-cases` those in the folder of each Svelte version.

## Open questions

None.
