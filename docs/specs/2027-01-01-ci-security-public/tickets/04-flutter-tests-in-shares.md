---
id: ci-security-public/04
type: story
title: "The Flutter tests run in shares"
status: done
blocked_by: [02]
covers: [R3, R4]
areas: [check/flutter-tests]
size: S
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 04: The Flutter tests run in shares

## Outcome

The tests of both Flutter packages run in shares, and the join proves every case of Flutter. Demo path: run both shares of `33-flutter-tests`, keep the records of each, and run `bun run check flutter --join <folder>`.

## Why

The Flutter tests are one of the long parts that a single runner cannot finish in time. Spec: ci-security-public R3, R4.

## Interfaces

Consumes (exists at this ticket's base):
- `splits?: true` in `Check` (from 02)
- `export type Share = { index: number; count: number }` (from 02)
- `bun run check [part…] --join <folder>` (from 02)

Produces (exact, because 20 builds on it):
- `33-flutter-tests` can be split.

## Acceptance criteria

- [ ] AC1 Given two shares of `33-flutter-tests`, then together they hold every test of `flutter/pickman` and of `flutter/gallery` that the whole run holds, and none twice. Verify: a test that compares the tests in the events of the Flutter runner.
- [ ] AC2 Given the records of two real shares, when `bun run check flutter --join <folder>` runs, then it ends with 0. Without the records of one share it ends with 1 and names the missing cases. Verify: both runs, with their output in the pull request.
- [ ] AC3 Given a test that fails, then the share that holds it fails with the place and the name of the test, as the whole run does. Verify: a test in a copy of the repository.

## Test seam

The check of the Flutter tests, run in a copy of the repository with a small package.

## Edge cases to pin

- All cases of the gallery stand in one test file. When its tests are divided, two shares write parts of the same record, and the join puts them together.
- A share that gets no test of one package passes with a note.

## Scope

Owns: the check of the Flutter tests.
Touches shared: none.
Out of scope: the number of shares on GitHub (20), and the pictures of Flutter.

## Open questions

None.
